import maxmind from 'maxmind';
import path from 'path';

function test() {
  const dbPath = path.resolve(process.cwd(), 'node_modules/@maxminddatabase/geolite2/database/GeoLite2-ASN.mmdb');
  const reader = maxmind.openSync(dbPath);
  const result = reader.get('8.8.8.8');
  console.log('Result for 8.8.8.8:', result);
}

test();
