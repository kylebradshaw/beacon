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

    it('should return null for coordinates outside both states', () => {
      // Middle of the Atlantic
      expect(detectState(40.0, -60.0)).toBeNull();
      // Florida
      expect(detectState(28.0, -82.0)).toBeNull();
      // Pacific Ocean
      expect(detectState(37.0, -122.0)).toBeNull();
    });

    it('should return the correct state for edge coordinates on bounds', () => {
      // MA north bound
      expect(detectState(42.89, -71.0)).toBe('ma');
      // TN south bound
      expect(detectState(34.98, -86.0)).toBe('tn');
    });
  });
});
