// The phone's position for "nearest first" (D57, D58): asked for while in use only; refused,
// off or failing gives null.
import * as Location from 'expo-location';

import { phonePosition } from '../src/data';
import { positionIfAllowed, turnOnLocation } from '../src/data/location';

const granted = { status: 'granted', granted: true } as never;
const refused = { status: 'denied', granted: false } as never;
const blocked = { status: 'denied', granted: false, canAskAgain: false } as never;
const fix = (lat: number, lon: number) => ({ coords: { latitude: lat, longitude: lon } }) as never;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('phonePosition', () => {
  it('asks for location while in use, never in the background', async () => {
    await phonePosition();
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('does not ask for what is already allowed, or what the phone will not ask again', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(granted);
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fix(31.52, 74.35));
    expect(await phonePosition()).toEqual({ lat: 31.52, lon: 74.35 });
    expect(await positionIfAllowed()).toEqual({ lat: 31.52, lon: 74.35 });
    expect(await turnOnLocation()).toEqual({ lat: 31.52, lon: 74.35 });
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(blocked);
    expect(await phonePosition()).toBeNull();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(refused);
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  });

  it('shows no prompt of any kind for a read that may not ask', async () => {
    expect(await positionIfAllowed()).toBeNull();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce(granted);
    await positionIfAllowed();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mayShowUserSettingsDialog: false }),
    );
  });

  it('is null when location is refused', async () => {
    expect(await phonePosition()).toBeNull();
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('is null when location is switched off on the phone', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValueOnce(granted);
    jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValueOnce(false);
    expect(await phonePosition()).toBeNull();
  });

  it('uses a recent fix, or asks for a new one', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(granted);
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValueOnce(fix(31.52, 74.35));
    expect(await phonePosition()).toEqual({ lat: 31.52, lon: 74.35 });
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
    jest.mocked(Location.getCurrentPositionAsync).mockResolvedValueOnce(fix(31.5, 74.3));
    expect(await phonePosition()).toEqual({ lat: 31.5, lon: 74.3 });
  });

  it('is null, with no error, when the phone cannot say', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockRejectedValueOnce(new Error('x'));
    expect(await phonePosition()).toBeNull();
  });
});
