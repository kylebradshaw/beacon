import { detectState } from './active-state-detector.service';

describe('ActiveStateDetectorService', () => {
  describe('detectState (pure function)', () => {
    it('should return "ma" for coordinates inside Massachusetts bounds', () => {
      // Boston area
      expect(detectState(42.36, -71.06)).toBe('ma');
      // Springfield, western MA
      expect(detectState(42.1, -72.59)).toBe('ma');
    });

    it('should return "tn" for coordinates inside Tennessee bounds', () => {
      // Monteagle
      expect(detectState(35.24, -85.84)).toBe('tn');
      // Nashville
      expect(detectState(36.16, -86.78)).toBe('tn');
      // Memphis area
      expect(detectState(35.15, -90.05)).toBe('tn');
    });

    it('should return null for coordinates outside every registered state', () => {
      // Middle of the Atlantic
      expect(detectState(40.0, -60.0)).toBeNull();
      // Mexico (south of TX)
      expect(detectState(25.0, -100.0)).toBeNull();
      // Open Pacific (well outside HI bounds)
      expect(detectState(35.0, -150.0)).toBeNull();
    });

    it('should return the correct state for edge coordinates on bounds', () => {
      // TN south bound — overlaps AL bbox; smallest-area tiebreak picks TN.
      expect(detectState(34.98, -86.0)).toBe('tn');
      // Memphis sits inside both TN and AR bbox; smallest-area picks TN.
      expect(detectState(35.15, -90.05)).toBe('tn');
    });

    it('prefers smaller-bbox states over their larger neighbors', () => {
      // DC sits inside MD and VA bbox; the smallest-area tiebreak resolves it.
      expect(detectState(38.9072, -77.0369)).toBe('dc');
      // RI overlaps MA bbox; smallest-area picks RI.
      expect(detectState(41.82, -71.41)).toBe('ri');
    });
  });
});
