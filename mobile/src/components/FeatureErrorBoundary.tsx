import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Sentry from '@sentry/react-native';

interface Props {
  featureName: string;
  children: React.ReactNode;
  /** Compact mode isolates sub-features (e.g. overlays/modals) without replacing the screen. */
  compact?: boolean;
  /** Optional fallback navigation handler when a full screen fails. */
  onGoBack?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class FeatureErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected feature error' };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (__DEV__) {
      console.warn(`[FeatureErrorBoundary:${this.props.featureName}]`, error?.message, errorInfo?.componentStack);
    }
    try {
      Sentry.captureException(error, {
        tags: { feature: this.props.featureName },
      });
    } catch {
      // Ignore telemetry failures inside error boundary
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.compact) {
      return null;
    }

    return (
      <View style={styles.container}>
        <Text style={styles.title}>{this.props.featureName} paused</Text>
        <Text style={styles.subtitle}>
          This section ran into an unexpected issue. Other features are still working normally.
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.retryBtn} onPress={this.handleRetry} activeOpacity={0.85}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
          {this.props.onGoBack ? (
            <TouchableOpacity style={styles.backBtn} onPress={this.props.onGoBack} activeOpacity={0.85}>
              <Text style={styles.backText}>Go Back</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }
}

export function withFeatureBoundary<P extends object>(
  Component: React.ComponentType<P>,
  featureName: string,
): React.FC<P> {
  const Wrapped: React.FC<P> = (props) => (
    <FeatureErrorBoundary featureName={featureName}>
      <Component {...props} />
    </FeatureErrorBoundary>
  );
  Wrapped.displayName = `WithFeatureBoundary(${featureName})`;
  return Wrapped;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05060A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 20,
    maxWidth: 300,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  retryBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: {
    color: '#05060A',
    fontSize: 14,
    fontWeight: '700',
  },
  backBtn: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  backText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
});
