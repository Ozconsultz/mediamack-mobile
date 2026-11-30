import { useState } from 'react';
import { Alert } from 'react-native';
import { Button } from '@/components/ui';
import { useSettings } from '@/context/SettingsContext';
import { generateAssistText, type AiAssistKind } from '@/lib/aiAssist';

/** Small opt-in composer helper. Hidden unless AI assist is enabled. */
export function AiAssistButton({
  kind,
  context,
  current,
  append = false,
  onGenerated,
  disabled = false,
  title = 'AI write',
}: {
  kind: AiAssistKind;
  context?: string;
  current?: string;
  append?: boolean;
  onGenerated: (value: string) => void;
  disabled?: boolean;
  title?: string;
}) {
  const { settings } = useSettings();
  const [busy, setBusy] = useState(false);

  if (!settings.aiAssistEnabled) return null;

  const write = async () => {
    setBusy(true);
    try {
      const draft = await generateAssistText({ kind, context, current });
      const next =
        append && current?.trim() ? `${current.trim()}\n\n${draft}` : draft;
      onGenerated(next);
    } catch (error) {
      Alert.alert(
        'AI assist unavailable',
        error instanceof Error ? error.message : 'Could not generate a draft.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      title={busy ? 'Writing…' : title}
      variant="ghost"
      loading={busy}
      disabled={disabled || busy}
      onPress={() => void write()}
    />
  );
}
