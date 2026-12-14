import { Request, Response } from 'express';
import { supabase } from '../lib/supabase';

export async function getAuthUser(
  req: Request,
): Promise<{ id: string; email?: string; phone?: string } | null> {
  if (!supabase) return null;
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? undefined,
      phone: data.user.phone ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
): Promise<{ id: string; email?: string; phone?: string } | null> {
  if (!supabase) {
    res.status(503).json({ error: 'Database auth is not configured on backend' });
    return null;
  }
  const user = await getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized: valid Supabase session token required' });
    return null;
  }
  return user;
}
