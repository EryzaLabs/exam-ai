import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { recordNonFatalError } from '@/services/error-reporting';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    recordNonFatalError(error, { action: 'react_error_boundary' });
  }

  handleRecover = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.subtitle}>
            Your saved progress and purchases are safe. Tap below to continue.
          </Text>
          <TouchableOpacity onPress={this.handleRecover} style={styles.btn}>
            <Text style={styles.btnText}>Reload Screen</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#16241f',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: { color: '#f2c94c', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#d5dfd9', fontSize: 14, textAlign: 'center', maxWidth: 320, lineHeight: 20 },
  btn: { backgroundColor: '#f2c94c', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 10, marginTop: 6 },
  btnText: { color: '#16241f', fontWeight: '800', fontSize: 14 },
});

export default ErrorBoundary;
