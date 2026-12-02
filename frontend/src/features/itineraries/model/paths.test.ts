import { describe, expect, it } from 'vitest';
import { myItineraryPath, publicItineraryPath, withPage } from './paths';

describe('itinerary paths', () => {
  it('builds owner and public detail paths', () => {
    expect(myItineraryPath('abc')).toBe('/itineraries/mine/abc');
    expect(publicItineraryPath('abc')).toBe('/itineraries/abc');
  });

  it('encodes ids so a crafted id cannot change the path', () => {
    expect(myItineraryPath('../x')).toBe('/itineraries/mine/..%2Fx');
  });

  it('keeps page 1 canonical and adds later pages', () => {
    expect(withPage('/itineraries/mine', 1)).toBe('/itineraries/mine');
    expect(withPage('/itineraries/mine', 3)).toBe('/itineraries/mine?page=3');
  });
});
