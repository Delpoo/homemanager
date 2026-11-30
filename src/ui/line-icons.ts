/** 0.15 (mockup v18): symbols on the plan draw the mockup's thin-line icons. A symbol keeps the
 * Home Assistant icon it was given; the closest line icon stands in for it, and an icon with
 * no match is still drawn by Home Assistant. */
import { LINE_ICONS } from './line-icon-paths.js';

/** Home Assistant icon name (without «mdi:») → line icon. Checked in order: first match wins. */
const MATCHES: [RegExp, string][] = [
  [/^(air-conditioner|hvac)/, 'ac'],
  [/^(air-purifier|air-filter)/, 'wind'],
  [/^(ceiling-fan|fan)/, 'fan'],
  [/^(television|monitor|projector)/, 'tv'],
  [/^(speaker|cast|music)/, 'volume'],
  [/^(robot-vacuum|robot-mower|robot)/, 'robot'],
  [/^(curtains|blinds|roller-shade|window-shutter)/, 'curtain'],
  [/^(door|gate|garage)/, 'door'],
  [/^window/, 'windowIc'],
  [/^(water-alert|water-off|pipe-leak|leak)/, 'water'],
  [/^(water-percent|water|drop)/, 'water'],
  [/^(flower|leaf|sprout|plant|cactus|tree|seed)/, 'leaf'],
  [/^(meter-electric|meter|counter)/, 'meter'],
  [/^(lightning|flash|power-plug|transmission-tower|solar)/, 'flash'],
  [/^(thermometer|thermostat|home-thermometer)/, 'thermo'],
  [/^(lightbulb|lamp|ceiling-light|floor-lamp|led-strip|light)/, 'bulb'],
  [/^(router|wifi|access-point)/, 'wifi'],
  [/^(hub|server|nas|lan|ethernet|switch)/, 'router'],
  [/^(remote)/, 'remote'],
  [/^(fridge|refrigerator)/, 'fridge'],
  [/^(washing-machine|tumble-dryer|dishwasher)/, 'washer'],
  [/^(radiator|heater|fire)/, 'heater'],
  [/^(stove|kitchen|microwave|kettle|coffee)/, 'kitchen'],
  [/^(battery)/, 'battery'],
  [/^(motion-sensor|motion|run|walk|human)/, 'sensor'],
  [/^(smoke-detector|alarm|bell)/, 'bell'],
  [/^(lock)/, 'lock'],
  [/^(camera|cctv|webcam)/, 'eye'],
  [/^(home|house)/, 'home'],
  [/^(rotate-3d|weather-windy|weather-dust)/, 'wind'],
  [/^(sun|weather-sunny|white-balance-sunny)/, 'sun'],
  [/^(moon|weather-night)/, 'moon'],
  [/^(clock|timer|alarm-clock)/, 'clock'],
  [/^(chart|gauge|speedometer)/, 'gauge'],
  [/^(play|media)/, 'play'],
  [/^(snowflake)/, 'snow'],
];

/** The line icon for a Home Assistant icon, or null when none is close enough. */
export function lineIconFor(icon: string | null | undefined): string | null {
  if (!icon) return null;
  const name = icon.replace(/^mdi:/, '');
  if (LINE_ICONS[name]) return name;
  return MATCHES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** The icon as SVG: the mockup's line icon, or Home Assistant's own when there is no match. */
export function symbolIconHtml(icon: string | null | undefined, size = 17): string {
  const line = lineIconFor(icon);
  if (line)
    return `<svg class="line-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${LINE_ICONS[line]}"></path></svg>`;
  if (!icon) return '';
  const safe = icon.replace(/[^a-z0-9:-]/gi, '');
  return `<ha-icon icon="${safe}" aria-hidden="true"></ha-icon>`;
}

/** Any line icon by its mockup name, for the app's own buttons. */
export function lineIcon(name: string, size = 18, width = 1.8): string {
  const path = LINE_ICONS[name];
  return path
    ? `<svg class="line-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"></path></svg>`
    : '';
}
