const repository = 'https://github.com/yaaabs/pamasko-wheel';
const version = 'v1.0.0-beta.1';
const filename = 'pamasko-wheel.apk';

export const release = {
  name: 'Pamasko Wheel',
  version,
  filename,
  url: `${repository}/releases/download/${version}/${filename}`,
  releases: `${repository}/releases`,
  notes: `${repository}/releases/tag/${version}`,
  bytes: 115347501,
  sha256: '69afd33e034c32fa54bc6e0f9649908f961e94293d280736e4d5850c794f9f8f',
  support: 'brianyabutech@gmail.com',
  play: { status: 'Planned', url: null },
  status: 'Android beta',
} as const;
