import { GeoLite2 } from '@maxminddatabase/geolite2';

async function test() {
  const asnDb = new GeoLite2('ASN');
  const reader = asnDb.reader;
  const result = reader.asn('8.8.8.8');
  console.log('ASN 8.8.8.8:', result);

  const result2 = reader.asn('157.240.22.35'); // Facebook
  console.log('ASN 157.240.22.35:', result2);

  const result3 = reader.asn('1.1.1.1');
  console.log('ASN 1.1.1.1:', result3);
}

test();
