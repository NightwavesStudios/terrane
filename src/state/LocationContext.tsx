import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { UserLocation } from "../types/location";

export type LocationStatus =
  | "idle"
  | "locating"
  | "ready"
  | "denied"
  | "unavailable"
  | "error";

interface LocationContextValue {
  location: UserLocation | null;
  status: LocationStatus;
  error: string;
  locate: () => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

function failureMessage(failure: GeolocationPositionError): string {
  if (failure.code === failure.PERMISSION_DENIED) {
    return "Location permission is blocked. Allow this site to use your location, then try again.";
  }
  if (failure.code === failure.POSITION_UNAVAILABLE) {
    return "Your location is unavailable right now.";
  }
  return "Reading your location took too long. Try again.";
}

/**
 * Ask the browser for a fresh fix only when the reader asks for one. The fix is
 * never stored or sent anywhere; distances are calculated in the page.
 */
export function LocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const locate = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unavailable");
      setError("This browser does not support location.");
      return;
    }

    const request = requestRef.current + 1;
    requestRef.current = request;
    setStatus("locating");
    setError("");

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (request !== requestRef.current) return;
          if (
            !Number.isFinite(position.coords.latitude) ||
            !Number.isFinite(position.coords.longitude)
          ) {
            setStatus("error");
            setError("Your location could not be read.");
            return;
          }
          setLocation({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            accuracyM: Number.isFinite(position.coords.accuracy)
              ? position.coords.accuracy
              : 0,
            updatedAt: Date.now(),
            revision: request,
          });
          setStatus("ready");
        },
        (failure) => {
          if (request !== requestRef.current) return;
          setStatus(
            failure.code === failure.PERMISSION_DENIED
              ? "denied"
              : failure.code === failure.POSITION_UNAVAILABLE
                ? "unavailable"
                : "error",
          );
          setError(failureMessage(failure));
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
      );
    } catch {
      if (request !== requestRef.current) return;
      setStatus("error");
      setError("Your location could not be read.");
    }
  }, []);

  const value = useMemo<LocationContextValue>(
    () => ({ location, status, error, locate }),
    [location, status, error, locate],
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export function useUserLocation(): LocationContextValue {
  const value = useContext(LocationContext);
  if (!value) {
    throw new Error("useUserLocation must be used inside LocationProvider");
  }
  return value;
}
