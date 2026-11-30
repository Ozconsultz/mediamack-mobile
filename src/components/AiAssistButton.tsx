import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Button } from '@/components/ui';
import { useServer } from '@/context/ServerContext';
import { useSettings } from '@/context/SettingsContext';
import { generateAssistText, type AiAssistKind } from '@/lib/aiAssist';
import { aiProviderRequiresKey, hasAiKey } from '@/lib/aiKeys';

/** Small opt-in composer helper. Hidden unless AI assist is enabled and usable. */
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
  const { capabilities } = useServer();
  const [busy, setBusy] = useState(false);
  const [keyReady, setKeyReady] = useState(false);
  const provider = settings.aiProvider;

  useEffect(() => {
    let active = true;
    void hasAiKey(provider).then((ready) => {
      if (active) setKeyReady(ready);
    });
    return () => {
      active = false;
    };
  }, [provider]);

  if (
    !settings.aiAssistEnabled ||
    !capabilities.aiAssist ||
    (aiProviderRequiresKey(provider) && !keyReady)
  ) {
    return null;
  }

  const write = async () => {
    setBusy(true);
    try {
      const draft = await generateAssistText({ kind, context, current, provider });
      const next = append && current?.trim() ? `${current.trim()}\n\n${draft}` : draft;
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
