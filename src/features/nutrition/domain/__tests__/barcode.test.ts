import { expandUpcE, gtinChecksumValid, normalizeBarcode } from '../barcode';

describe('gtinChecksumValid', () => {
  it('accepts real codes of each length', () => {
    expect(gtinChecksumValid('8480000057105')).toBe(true); // EAN-13 (Mercadona product used in tests)
    expect(gtinChecksumValid('96385074')).toBe(true); // EAN-8 GS1 example
    expect(gtinChecksumValid('036000291452')).toBe(true); // UPC-A GS1 example
    expect(gtinChecksumValid('10012345678902')).toBe(true); // GTIN-14 example
  });
  it('rejects a wrong check digit or non-digits', () => {
    expect(gtinChecksumValid('8480000057106')).toBe(false);
    expect(gtinChecksumValid('84800000571a5')).toBe(false);
    expect(gtinChecksumValid('1234567')).toBe(false);
  });
});

describe('expandUpcE', () => {
  it('expands each UPC-E pattern and checks the result', () => {
    expect(expandUpcE('04252614')).toBe('042100005264'); // last digit 2
    expect(expandUpcE('01234505')).toBe('012000003455'); // last digit 0
    expect(expandUpcE('01234565')).toBe('012345000065'); // last digit 6 (5–9 pattern)
    expect(expandUpcE('04252615')).toBeNull(); // wrong check digit
    expect(expandUpcE('24252614')).toBeNull(); // number system must be 0/1
  });
});

describe('normalizeBarcode', () => {
  it('cleans spaces and dashes and keeps valid codes as read', () => {
    expect(normalizeBarcode(' 8 480000-057105 ')).toBe('8480000057105');
    expect(normalizeBarcode('036000291452')).toBe('036000291452');
  });
  it('expands UPC-E only when it is not a valid EAN-8', () => {
    expect(normalizeBarcode('96385074')).toBe('96385074');
    expect(normalizeBarcode('04252614')).toBe('042100005264');
  });
  it('rejects misreads, typos and unsupported lengths', () => {
    expect(normalizeBarcode('8480000057106')).toBeNull();
    expect(normalizeBarcode('848000005710')).toBeNull();
    expect(normalizeBarcode('12345')).toBeNull();
    expect(normalizeBarcode('https://example.test')).toBeNull();
    expect(normalizeBarcode('')).toBeNull();
  });
});
