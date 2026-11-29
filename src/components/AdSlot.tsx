/**
 * Ad slot placeholder.
 *
 * Native ads are disabled until a real AdMob app ID and unit IDs are provisioned
 * and a native rebuild includes the ads module. Keeping this component as a
 * no-op preserves the layout hook without loading any ads-native code at
 * startup.
 */
export function AdSlot({
  height: _height = 76,
  style: _style,
  label: _label = 'Sponsored',
}: {
  label?: string;
  height?: number;
  style?: object;
}) {
  return null;
}
