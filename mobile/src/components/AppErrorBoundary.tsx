import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Sentry from '@sentry/react-native';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class AppErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('AppErrorBoundary caught an error:', error, errorInfo);
    Sentry.captureException(error);
  }

  handleRestart = () => {
    // Basic reset. In a real app, you might use RNRestart or similar here.
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Oops!</Text>
          <Text style={styles.errorMsg}>Something went wrong, please restart the app.</Text>
          <TouchableOpacity style={styles.restartBtn} onPress={this.handleRestart}>
            <Text style={styles.restartBtnText}>Restart</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  errorBox: {
    flex: 1,
    backgroundColor: '#0B0F19',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    color: '#EF4444',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  errorMsg: {
    color: '#F8FAFC',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  restartBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  restartBtnText: {
    color: '#05060A',
    fontSize: 15,
    fontWeight: '600',
  },
});
