// Regenerate the short ambient loops locally. Vercel serves the committed files.
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';

const dir = 'public/assets/audio';
await mkdir(dir + '/mobile', { recursive: true });
for (const [name, seconds, channels] of [
  ['fireplace_loop', 16, 2], ['winter_wind', 12, 2], ['snow_sleet', 12, 2],
  ['shortwave_scan', 20, 1], ['shortwave_static', 10, 1],
]) {
  // Crossfade the tail into the first second, then loop back to second one.
  const filter = '[0:a]asplit[body][head];' +
    '[body]atrim=start=1:end=' + (seconds + 1) + ',asetpts=PTS-STARTPTS[body];' +
    '[head]atrim=end=1[head];[body][head]acrossfade=d=1:c1=qsin:c2=qsin';
  execFileSync('ffmpeg', [
    '-loglevel', 'error', '-y', '-i', dir + '/' + name + '.mp3', '-filter_complex', filter,
    '-map_metadata', '-1', '-ac', String(channels), '-codec:a', 'libmp3lame',
    '-b:a', channels === 2 ? '96k' : '48k', dir + '/mobile/' + name + '.mp3',
  ]);
}
