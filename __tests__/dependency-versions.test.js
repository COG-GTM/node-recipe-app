const fs = require('fs');
const path = require('path');

// CVE-2026-140238: node-tar path traversal, fixed in tar 8.0.0.
const MIN_TAR_MAJOR = 8;

describe('Dependency security guards', () => {
  test('package-lock.json resolves every tar to >= 8.0.0', () => {
    const lock = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package-lock.json'), 'utf8'));
    const tarEntries = Object.entries(lock.packages)
      .filter(([location]) => location === 'node_modules/tar' || location.endsWith('/node_modules/tar'));
    const vulnerable = tarEntries
      .filter(([, pkg]) => Number(pkg.version.split('.')[0]) < MIN_TAR_MAJOR)
      .map(([location, pkg]) => `${location}@${pkg.version}`);

    expect(tarEntries.length).toBeGreaterThan(0);
    expect(vulnerable).toEqual([]);
  });

  test('installed tar is >= 8.0.0', () => {
    const { version } = require('tar/package.json');
    expect(Number(version.split('.')[0])).toBeGreaterThanOrEqual(MIN_TAR_MAJOR);
  });
});
