import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  saveDiagnosticsReport,
  saveLastCrash,
  shareDiagnostics,
} from '@/lib/diagnostics';
import { resetLocalData } from '@/lib/storage';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Last-resort native screen so a startup crash is visible without adb. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('Mediamack startup error', error, info.componentStack);
    saveLastCrash(error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  private handleReset = async (): Promise<void> => {
    try {
      await resetLocalData();
    } finally {
      this.setState({ error: null });
    }
  };

  private handleShare = (): void => {
    void shareDiagnostics().catch(() => {
      Alert.alert('Diagnostics', 'A share sheet is not available on this device.');
    });
  };

  private handleSave = async (): Promise<void> => {
    try {
      const uri = await saveDiagnosticsReport();
      Alert.alert('Diagnostics saved', uri);
    } catch {
      Alert.alert('Diagnostics', 'The report could not be saved on this device.');
    }
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>MEDIAMACK DIAGNOSTICS</Text>
          <Text style={styles.title}>The app hit a startup error</Text>
          <Text style={styles.body}>
            This screen is shown so the error can be reported without a computer. Retry first; if it
            keeps happening, share the privacy-safe diagnostics, then reset local app data and sign
            in again.
          </Text>
          <Text style={styles.error}>{error.message || String(error)}</Text>
          <Pressable style={styles.primary} onPress={this.handleRetry}>
            <Text style={styles.primaryText}>Retry</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={this.handleShare}>
            <Text style={styles.secondaryText}>Share diagnostics</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={() => void this.handleSave()}>
            <Text style={styles.secondaryText}>Save diagnostics to file</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={() => void this.handleReset()}>
            <Text style={styles.secondaryText}>Reset local data</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F8FC',
  },
  content: {
    padding: 24,
    paddingTop: 64,
  },
  eyebrow: {
    color: '#176BC7',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  title: {
    color: '#10243A',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
  },
  body: {
    color: '#53657A',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
  },
  error: {
    backgroundColor: '#E8EEF6',
    borderRadius: 12,
    color: '#7A1F2B',
    fontFamily: 'monospace',
    fontSize: 13,
    lineHeight: 19,
    padding: 14,
    marginBottom: 22,
  },
  primary: {
    alignItems: 'center',
    backgroundColor: '#176BC7',
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 10,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondary: {
    alignItems: 'center',
    borderColor: '#C7D5E5',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    marginBottom: 10,
  },
  secondaryText: {
    color: '#176BC7',
    fontSize: 15,
    fontWeight: '600',
  },
});
