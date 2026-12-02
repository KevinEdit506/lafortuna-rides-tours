import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CreditCard,
  Radio,
  Smartphone,
  Bike,
  CarFront,
  CheckCircle2,
  Circle,
  Clock3,
  Compass,
  Heart,
  Home,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plane,
  Plus,
  Route as RouteIcon,
  Search,
  ShieldCheck,
  Star,
  X,
  UserRound,
  Utensils,
  UsersRound,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { User } from "firebase/auth";

import misticoImage from "../assets/mistico-bridges.jpg";
import riverImage from "../assets/penas-blancas.jpg";
import { DriverDashboardContent } from "../components/DriverDashboard";
import { trackAnalyticsEvent } from "../lib/firebase-analytics";
import { saveBooking } from "../lib/firebase-bookings";
import { subscribeToPaymentRequests, type PaymentRequest } from "../lib/payment-requests";
import {
  confirmPhoneCode,
  isFirebaseAuthConfigured,
  registerUser,
  sendPhoneCode,
  signInUser,
  signInUserWithGoogle,
  hasDriverRole,
  signOutUser,
  subscribeToUser,
} from "../lib/firebase-auth";
import type { ConfirmationResult } from "firebase/auth";

type MapsWindow = Window & {
  google?: {
    maps?: {
      DirectionsService: new () => {
        route: (request: unknown, callback: (result: unknown, status: string) => void) => void;
      };
      DirectionsStatus: { OK: string };
      TravelMode: { DRIVING: string };
      places?: {
        Autocomplete: new (
          input: HTMLInputElement,
          options?: unknown,
        ) => {
          addListener: (event: string, callback: () => void) => void;
          getPlace: () => { formatted_address?: string; name?: string };
        };
      };
      Geocoder?: new () => {
        geocode: (
          request: { location: { lat: number; lng: number } },
          callback: (results: Array<{ formatted_address?: string }>, status: string) => void,
        ) => void;
      };
    };
  };
};

type TourCard = {
  image: string;
  title: string;
  meta: string;
  distance: string;
  rating: string;
  category: string;
  summary: string;
  price: string;
  priceCrc: number;
  priceUsd: number;
};

type ReservationSummary = {
  id: string;
  title: string;
  details: string;
  status: "requested" | "scheduled";
};

type BlogArticle = {
  slug: string;
  image: string;
  category: string;
  readTime: string;
  title: string;
  excerpt: string;
  paragraphs: string[];
};

type FeatureKey = "food" | "ride" | "send" | "motorbike" | "booking" | "promotion";

function getFeatureContent(feature: FeatureKey, language: "es" | "en") {
  const spanish = language === "es";
  const content = {
    food: {
      title: spanish ? "Alimentos" : "Food",
      eyebrow: spanish ? "Servicio local" : "Local service",
      description: spanish
        ? "Coordina un traslado para recoger alimentos en La Fortuna. Indica el punto de recogida y el destino para solicitar disponibilidad."
        : "Arrange a ride to pick up food in La Fortuna. Add the pickup point and destination to request availability.",
      action: spanish ? "Configurar traslado" : "Set up a ride",
    },
    ride: {
      title: spanish ? "Viajes" : "Rides",
      eyebrow: spanish ? "Movilidad local" : "Local mobility",
      description: spanish
        ? "Calcula tu ruta, revisa la distancia y solicita un traslado privado o compartido."
        : "Calculate your route, review the distance, and request a private or shared ride.",
      action: spanish ? "Abrir formulario de viaje" : "Open ride form",
    },
    send: {
      title: spanish ? "Enviar artículos" : "Send items",
      eyebrow: spanish ? "Traslado de artículos" : "Item transport",
      description: spanish
        ? "Solicita ayuda para trasladar artículos entre dos puntos de La Fortuna. La disponibilidad se coordina con el operador."
        : "Request help transporting items between two points in La Fortuna. Availability is coordinated with the operator.",
      action: spanish ? "Solicitar traslado" : "Request transport",
    },
    motorbike: {
      title: "Express",
      eyebrow: spanish ? "Movilidad ágil" : "Agile mobility",
      description: spanish
        ? "Consulta disponibilidad para una opción de movilidad en moto y coordina los detalles de tu viaje."
        : "Check motorbike mobility availability and coordinate the details of your ride.",
      action: spanish ? "Consultar disponibilidad" : "Check availability",
    },
    booking: {
      title: spanish ? "Mis Viajes" : "My Trips",
      eyebrow: spanish ? "Planifica tu viaje" : "Plan your trip",
      description: spanish
        ? "Revisa tus solicitudes de esta sesión y agenda un tour escogiendo primero el tipo de actividad."
        : "Review this session's requests and schedule a tour by choosing an activity type first.",
      action: spanish ? "Agendar un tour" : "Schedule a tour",
    },
    promotion: {
      title: "Pizza La Fortuna",
      eyebrow: spanish ? "Promoción local" : "Local promotion",
      description: spanish
        ? "Consulta disponibilidad de la promoción 2x1 y coordina la entrega o recogida directamente con el contacto local."
        : "Ask about the 2-for-1 promotion and coordinate delivery or pickup directly with the local contact.",
      action: spanish ? "Consultar por WhatsApp" : "Ask on WhatsApp",
    },
  } as const;
  return content[feature];
}

function getFeatureIcon(feature: FeatureKey) {
  if (feature === "food") return Utensils;
  if (feature === "ride") return Plane;
  if (feature === "send") return Package;
  if (feature === "motorbike") return Bike;
  if (feature === "booking") return CalendarDays;
  return Star;
}

function featureFromHash(hash: string): FeatureKey | null {
  const value = hash.replace(/^#feature\//, "");
  return ["food", "ride", "send", "motorbike", "booking", "promotion"].includes(value)
    ? (value as FeatureKey)
    : null;
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TuraVía | Transfers & Tours in Arenal" },
      {
        name: "description",
        content:
          "Reserve traslados privados y tours bilingües en La Fortuna, Costa Rica. Tarifas claras, atención local y experiencias memorables cerca del Arenal.",
      },
      { property: "og:title", content: "TuraVía | Transfers & Tours in Arenal" },
      {
        property: "og:description",
        content:
          "Traslados privados y tours bilingües en La Fortuna, Costa Rica. Tarifas claras, atención local y experiencias memorables cerca del Arenal.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://kevinedit506.github.io/lafortuna-rides-tours/" },
      { property: "og:site_name", content: "TuraVía" },
      { property: "og:locale", content: "es_CR" },
      {
        property: "og:image",
        content:
          "https://kevinedit506.github.io/lafortuna-rides-tours/social-preview.jpg?v=20260914-2",
      },
      { property: "og:image:width", content: "2560" },
      { property: "og:image:height", content: "1440" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "TuraVía | Transfers & Tours in Arenal" },
      {
        name: "twitter:description",
        content:
          "Traslados privados y tours bilingües en La Fortuna, Costa Rica. Tarifas claras y atención local.",
      },
      {
        name: "twitter:image",
        content:
          "https://kevinedit506.github.io/lafortuna-rides-tours/social-preview.jpg?v=20260914-2",
      },
    ],
  }),
  component: Index,
});

const copy = {
  es: {
    place: "La Fortuna",
    transfers: "Traslados",
    tours: "Tours",
    origin: "Origen",
    destination: "Destino",
    private: "Privado",
    shared: "Compartido",
    now: "Ahora",
    schedule: "Programar",
    passengers: "Pasajeros",
    routePreview: "Ruta del viaje",
    agenda: "Agenda de viajes",
    scheduledTrip: "Viaje programado",
    pickupShort: "Origen",
    destinationShort: "Destino",
    distance: "Distancia",
    duration: "Tiempo estimado",
    mapsLoading: "Conectando con Google Maps…",
    mapsFallback: "Distancia y tiempo aproximados. Confirma el recorrido en Google Maps.",
    mapsExact: "Distancia por carretera · Google Maps",
    baseFare: "Tarifa base",
    timeFare: "Tiempo",
    distanceFare: "Distancia",
    dynamicFare: "Multiplicador dinámico",
    returnEmpty: "Regreso vacío",
    badRoad: "Camino malo",
    noReturn: "Solo ida",
    returnIncluded: "Ida y vuelta",
    roadNormal: "Recargo 50%",
    roadRough: "Recargo 20%",
    tolls: "Peajes y cuotas",
    paymentLocked: "Pago bloqueado después de confirmar",
    scheduledSuccess: "Viaje añadido a tu agenda",
    confirmedTitle: "Solicitud lista para WhatsApp",
    confirmedBody: "El mensaje fue preparado con tu ruta, horario y forma de pago.",
    remove: "Eliminar",
    estimate: "Tarifa estimada",
    trip: "Servicio de traslado",
    operations: "Costos operativos",
    platform: "Gestión y cobertura",
    total: "Total estimado",
    curation: "Selección local",
    escapes: "Experiencias en La Fortuna",
    explore: "Ver todas",
    reserveTour: "Reservar tour",
    payment: "Pago",
    card: "Tarjeta",
    cash: "Efectivo",
    sharedDestinations: "Destinos de pasajeros",
    passengerDestination: "Destino pasajero",
    exchangeLoading: "Consultando tipo de cambio BCCR…",
    exchangeSource: "Tipo de cambio de referencia BCCR",
    hours: "horas",
    reviewsEyebrow: "Experiencias compartidas",
    reviewsTitle: "Reseñas recientes",
    reviewsIntro: "Historias de viajeros que descubrieron La Fortuna con atención local.",
    reviewDisclosure:
      "Contenido de muestra para el diseño · reemplazar por reseñas autorizadas antes de publicar.",
    home: "Inicio",
    routes: "Viajes",
    chat: "Ayuda",
    profile: "Perfil",
  },
  en: {
    place: "La Fortuna",
    transfers: "Transfers",
    tours: "Tours",
    origin: "Pickup",
    destination: "Destination",
    private: "Private",
    shared: "Shared",
    now: "Now",
    schedule: "Schedule",
    passengers: "Passengers",
    routePreview: "Trip route",
    agenda: "Trip schedule",
    scheduledTrip: "Scheduled trip",
    pickupShort: "Pickup",
    destinationShort: "Destination",
    distance: "Distance",
    duration: "Estimated time",
    mapsLoading: "Connecting to Google Maps…",
    mapsFallback: "Approximate distance and time. Confirm your route in Google Maps.",
    mapsExact: "Road distance · Google Maps",
    baseFare: "Base fare",
    timeFare: "Time",
    distanceFare: "Distance",
    dynamicFare: "Dynamic multiplier",
    returnEmpty: "Empty return",
    badRoad: "Rough road",
    noReturn: "One way",
    returnIncluded: "Round trip",
    roadNormal: "50% surcharge",
    roadRough: "20% surcharge",
    tolls: "Tolls and fees",
    paymentLocked: "Payment locked after confirmation",
    scheduledSuccess: "Trip added to your schedule",
    confirmedTitle: "Request ready for WhatsApp",
    confirmedBody: "Your message was prepared with the route, timing, and payment method.",
    remove: "Remove",
    estimate: "Estimated fare",
    trip: "Transfer service",
    operations: "Operating costs",
    platform: "Management and coverage",
    total: "Estimated total",
    curation: "Local selection",
    escapes: "Experiences in La Fortuna",
    explore: "View all",
    reserveTour: "Book tour",
    payment: "Payment",
    card: "Card",
    cash: "Cash",
    sharedDestinations: "Passenger destinations",
    passengerDestination: "Passenger destination",
    exchangeLoading: "Checking BCCR exchange rate…",
    exchangeSource: "BCCR reference exchange rate",
    hours: "hours",
    reviewsEyebrow: "Shared experiences",
    reviewsTitle: "Recent reviews",
    reviewsIntro: "Stories from travelers who discovered La Fortuna with local care.",
    reviewDisclosure:
      "Sample content for layout · replace with authorized reviews before publishing.",
    home: "Home",
    routes: "Trips",
    chat: "Help",
    profile: "Profile",
  },
} as const;

function Index() {
  const localPlaceSuggestions = [
    "Centro de La Fortuna",
    "Parque Nacional Volcán Arenal",
    "Aeropuerto Internacional Juan Santamaría",
    "Terminal de buses de La Fortuna",
    "Puentes Colgantes Místico",
    "Río Peñas Blancas",
  ];
  const [language, setLanguage] = useState<"es" | "en">("es");
  const [mode, setMode] = useState<"transfers" | "tours">("transfers");
  const [activeNav, setActiveNav] = useState<"home" | "routes" | "profile">("home");
  const [bookingPageOpen, setBookingPageOpen] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#booking",
  );
  const [timing, setTiming] = useState<"now" | "schedule">("now");
  const [rideType, setRideType] = useState<"private" | "shared">("private");
  const [passengers, setPassengers] = useState(2);
  const [returnEmpty, setReturnEmpty] = useState(false);
  const [badRoad, setBadRoad] = useState(false);
  const [origin, setOrigin] = useState("Centro de La Fortuna");
  const [destination, setDestination] = useState("Parque Nacional Volcán Arenal");
  const [currentLocation, setCurrentLocation] = useState<string | null>(null);
  const [locationStatus, setLocationStatus] = useState<"idle" | "locating" | "ready" | "denied">(
    "idle",
  );
  const [passengerOrigins, setPassengerOrigins] = useState([
    "Centro de La Fortuna",
    "Centro de La Fortuna",
  ]);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "cash">("cash");
  const [tourPaymentMethod, setTourPaymentMethod] = useState<"cash" | "card">("cash");
  const [tourWhatsAppSelected, setTourWhatsAppSelected] = useState(true);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [bookingStatus, setBookingStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [tourConfirmation, setTourConfirmation] = useState<{
    id: string;
    title: string;
    price: string;
    method: "cash" | "card";
    persisted: boolean;
  } | null>(null);
  const [tripsTab, setTripsTab] = useState<"upcoming" | "past" | "favorites">("upcoming");
  const [favoriteTours, setFavoriteTours] = useState<string[]>([]);
  const [currentReservations, setCurrentReservations] = useState<ReservationSummary[]>([]);
  const [scheduledTrips, setScheduledTrips] = useState<string[]>([]);
  const [scheduleDate, setScheduleDate] = useState(() => {
    const today = new Date();
    const offset = today.getTimezoneOffset();
    return new Date(today.getTime() - offset * 60_000).toISOString().slice(0, 10);
  });
  const [scheduleTime, setScheduleTime] = useState("09:30");
  const [distanceKm, setDistanceKm] = useState(8);
  const [durationMinutes, setDurationMinutes] = useState(18);
  const [passengerDistances, setPassengerDistances] = useState<number[]>([8, 8]);
  const [passengerDurations, setPassengerDurations] = useState<number[]>([18, 18]);
  const [mapsStatus, setMapsStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [routeStatus, setRouteStatus] = useState<"idle" | "updating" | "updated">("idle");
  const [selectedTour, setSelectedTour] = useState<TourCard | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<BlogArticle | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<FeatureKey | null>(() =>
    typeof window === "undefined" ? null : featureFromHash(window.location.hash),
  );
  const [destinationSearchOpen, setDestinationSearchOpen] = useState(false);
  const [destinationQuery, setDestinationQuery] = useState("");
  const [tourPickerOpen, setTourPickerOpen] = useState(false);
  const [featureTransition, setFeatureTransition] = useState<"enter" | "exit">("enter");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeRole, setActiveRole] = useState<"client" | "driver">("client");
  const [driverRoleAvailable, setDriverRoleAvailable] = useState(false);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authMethod, setAuthMethod] = useState<"email" | "phone">("email");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [phoneVerification, setPhoneVerification] = useState<ConfirmationResult | null>(null);
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const dynamicMultiplier = 2.8;
  const returnMultiplier = returnEmpty ? 2 : 1;
  const roadMultiplier = badRoad ? 1.2 : 1.5;
  const tollsAndFees = 0;
  const mapsScriptLoaded = useRef(false);
  const originInputRef = useRef<HTMLInputElement>(null);
  const destinationInputRef = useRef<HTMLInputElement>(null);
  const t = copy[language];

  useEffect(() => {
    const unsubscribe = subscribeToUser(setUser);
    return () => unsubscribe?.();
  }, []);
  useEffect(() => {
    let active = true;
    if (!user) {
      setDriverRoleAvailable(false);
      setActiveRole("client");
      return () => {
        active = false;
      };
    }
    void hasDriverRole(user).then((available) => {
      if (active) setDriverRoleAvailable(available);
    });
    return () => {
      active = false;
    };
  }, [user]);
  useEffect(() => {
    if (!user?.uid) {
      setPaymentRequests([]);
      return;
    }
    const unsubscribe = subscribeToPaymentRequests(user.uid, setPaymentRequests);
    return () => unsubscribe?.();
  }, [user?.uid]);

  useEffect(() => {
    if (!selectedTour) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeTourDetail();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedTour]);

  useEffect(() => {
    if (!destinationSearchOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDestinationSearchOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [destinationSearchOpen]);

  useEffect(() => {
    if (!tourPickerOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTourPickerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [tourPickerOpen]);

  useEffect(() => {
    const handleBack = () => {
      const hash = window.location.hash;
      if (!hash.startsWith("#tour/")) setSelectedTour(null);
      if (!hash.startsWith("#blog/")) setSelectedArticle(null);
    };
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  useEffect(() => {
    if (!selectedArticle) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeArticleDetail();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedArticle]);

  useEffect(() => {
    const handleFeatureBack = () => {
      if (featureFromHash(window.location.hash)) {
        setSelectedFeature(featureFromHash(window.location.hash));
        setFeatureTransition("enter");
        return;
      }
      if (!selectedFeature) return;
      setFeatureTransition("exit");
      window.setTimeout(() => setSelectedFeature(null), 260);
    };
    window.addEventListener("popstate", handleFeatureBack);
    return () => window.removeEventListener("popstate", handleFeatureBack);
  }, [selectedFeature]);

  useEffect(() => {
    if (!selectedFeature) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFeatureTransition("exit");
      if (window.location.hash.startsWith("#feature/")) {
        window.setTimeout(() => window.history.back(), 260);
      } else {
        window.setTimeout(() => setSelectedFeature(null), 260);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedFeature]);

  useEffect(() => {
    const key = import.meta.env["VITE_GOOGLE_MAPS_API_KEY"];
    if (!key) {
      setMapsStatus("fallback");
      return;
    }
    if (mapsScriptLoaded.current || document.querySelector("script[data-google-maps]")) {
      mapsScriptLoaded.current = true;
      setMapsStatus("ready");
      return;
    }
    const script = document.createElement("script");
    script.dataset["googleMaps"] = "true";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places`;
    script.async = true;
    script.onload = () => {
      mapsScriptLoaded.current = true;
      setMapsStatus("ready");
    };
    script.onerror = () => setMapsStatus("fallback");
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationStatus("denied");
      return;
    }

    setLocationStatus("locating");
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const maps = (window as MapsWindow).google?.maps;
        if (!maps?.Geocoder) {
          setCurrentLocation(null);
          setLocationStatus("ready");
          return;
        }

        setCurrentLocation(null);
        setLocationStatus("locating");
        const geocoder = new maps.Geocoder();
        geocoder.geocode({ location: { lat: latitude, lng: longitude } }, (results, status) => {
          if (status === "OK" && results[0]?.formatted_address) {
            setCurrentLocation(results[0].formatted_address);
            setLocationStatus("ready");
            return;
          }
          setCurrentLocation(null);
          setLocationStatus("ready");
        });
      },
      () => {
        setLocationStatus("denied");
        setCurrentLocation(null);
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 12_000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [language, mapsStatus]);

  useEffect(() => {
    if (mapsStatus !== "ready" || !origin.trim() || !destination.trim()) return;
    setRouteStatus("updating");
    const maps = (window as MapsWindow).google?.maps;
    if (!maps) return;
    const service = new maps.DirectionsService();
    service.route(
      { origin, destination, travelMode: maps.TravelMode.DRIVING },
      (result: unknown, status) => {
        const leg = (
          result as {
            routes?: Array<{
              legs?: Array<{ distance?: { value: number }; duration?: { value: number } }>;
            }>;
          }
        )?.routes?.[0]?.legs?.[0];
        if (status !== maps.DirectionsStatus.OK || !leg?.distance?.value || !leg.duration?.value) {
          setRouteStatus("updated");
          return;
        }
        setDistanceKm(Math.max(1, Number(leg.distance.value) / 1000));
        setDurationMinutes(Math.max(1, Math.round(Number(leg.duration.value) / 60)));
        setRouteStatus("updated");
      },
    );
  }, [destination, mapsStatus, origin]);

  useEffect(() => {
    if (mapsStatus !== "fallback" || !origin.trim() || !destination.trim()) return;
    const fallbackDistance = Math.max(
      1,
      4 + ((origin.length * 7 + destination.length * 11) % 120) / 10,
    );
    setDistanceKm(fallbackDistance);
    setDurationMinutes(Math.max(3, Math.round(fallbackDistance * 2.2)));
    setRouteStatus("updated");
  }, [destination, mapsStatus, origin]);

  useEffect(() => {
    if (rideType !== "shared" || mapsStatus !== "fallback") return;
    setPassengerDistances((current) =>
      Array.from({ length: passengers }, (_, index) => {
        const passengerOrigin = passengerOrigins[index] ?? origin;
        const passengerDestination = destination;
        return Math.max(
          1,
          4 + ((passengerOrigin.length * 7 + passengerDestination.length * 11) % 120) / 10,
        );
      }),
    );
    setPassengerDurations(() =>
      Array.from({ length: passengers }, (_, index) => {
        const passengerOrigin = passengerOrigins[index] ?? origin;
        const passengerDestination = destination;
        const fallbackDistance = Math.max(
          1,
          4 + ((passengerOrigin.length * 7 + passengerDestination.length * 11) % 120) / 10,
        );
        return Math.max(3, Math.round(fallbackDistance * 2.2));
      }),
    );
  }, [destination, durationMinutes, mapsStatus, origin, passengerOrigins, passengers, rideType]);

  useEffect(() => {
    if (rideType !== "shared" || mapsStatus !== "ready") return;
    const maps = (window as MapsWindow).google?.maps;
    if (!maps) return;
    const service = new maps.DirectionsService();
    passengerOrigins.slice(0, passengers).forEach((passengerOrigin, index) => {
      const passengerDestination = destination;
      service.route(
        {
          origin: passengerOrigin,
          destination: passengerDestination,
          travelMode: maps.TravelMode.DRIVING,
        },
        (result: unknown, status) => {
          const leg = (
            result as {
              routes?: Array<{
                legs?: Array<{ distance?: { value: number }; duration?: { value: number } }>;
              }>;
            }
          )?.routes?.[0]?.legs?.[0];
          if (status === maps.DirectionsStatus.OK && leg?.distance?.value && leg.duration?.value) {
            setPassengerDistances((current) => {
              const next = [...current];
              next[index] = Math.max(1, leg.distance!.value / 1000);
              return next;
            });
            setPassengerDurations((current) => {
              const next = [...current];
              next[index] = Math.max(1, Math.round(leg.duration!.value / 60));
              return next;
            });
          }
        },
      );
    });
  }, [destination, mapsStatus, passengerOrigins, passengers, rideType]);

  useEffect(() => {
    if (mapsStatus !== "ready") return;
    const places = (window as MapsWindow).google?.maps?.places;
    if (!places) return;
    const setup = (input: HTMLInputElement | null, setter: (value: string) => void) => {
      if (!input || input.dataset["autocompleteReady"] === "true") return;
      const autocomplete = new places.Autocomplete(input, {
        componentRestrictions: { country: "cr" },
        types: ["geocode", "establishment"],
        fields: ["formatted_address", "name"],
      });
      autocomplete.addListener("place_changed", () => {
        const place = autocomplete.getPlace();
        setter(place.formatted_address ?? place.name ?? input.value);
      });
      input.dataset["autocompleteReady"] = "true";
    };
    setup(originInputRef.current, setOrigin);
    setup(destinationInputRef.current, setDestination);
  }, [mapsStatus]);

  useEffect(() => {
    let active = true;
    const refreshExchangeRate = () => {
      fetch("https://api.frankfurter.dev/v2/providers/bccr/rates?base=usd")
        .then((response) => {
          if (!response.ok) throw new Error("Exchange rate request failed");
          return response.json() as Promise<Array<{ quote: string; rate: number }>>;
        })
        .then((rates) => {
          const usdToCrc = rates.find((rate) => rate.quote === "CRC")?.rate;
          if (active && usdToCrc) setExchangeRate(usdToCrc);
        })
        .catch(() => undefined);
    };

    refreshExchangeRate();
    const refreshTimer = window.setInterval(refreshExchangeRate, 15 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, []);
  const fare = useMemo(() => {
    const crcToUsd = (amount: number) => amount / (exchangeRate ?? 500);
    const calculateCrc = (distance: number) => {
      const tripKm = distance * returnMultiplier;
      return Math.round(((tripKm / 11) * 764 + tripKm * 40) * dynamicMultiplier * roadMultiplier);
    };
    if (rideType === "private") {
      const totalCrc = calculateCrc(distanceKm);
      const service = Math.round(crcToUsd(totalCrc) * 100) / 100;
      return {
        base: 0,
        timeCharge: 0,
        distanceCharge: service,
        dynamicMultiplier,
        returnMultiplier,
        roadMultiplier,
        tollsAndFees,
        service,
        operations: 0,
        platform: tollsAndFees,
        total: Math.round((service + tollsAndFees) * 100) / 100,
        totalCrc,
        perPassenger: [] as Array<{
          destination: string;
          distance: number;
          duration: number;
          total: number;
        }>,
      };
    }
    const perPassenger = passengerOrigins.slice(0, passengers).map((_passengerOrigin, index) => {
      const passengerDistance = passengerDistances[index] ?? distanceKm;
      const totalCrc = calculateCrc(passengerDistance);
      const total = Math.round((crcToUsd(totalCrc) + tollsAndFees) * 100) / 100;
      return {
        destination,
        distance: passengerDistance,
        duration: passengerDurations[index] ?? durationMinutes,
        total,
      };
    });
    const total = perPassenger.reduce((sum, item) => sum + item.total, 0);
    return {
      base: 0,
      timeCharge: 0,
      distanceCharge: Math.round(crcToUsd(calculateCrc(distanceKm)) * 100) / 100,
      dynamicMultiplier,
      returnMultiplier,
      roadMultiplier,
      tollsAndFees,
      service: total,
      operations: 0,
      platform: 0,
      total: Math.round(total * 100) / 100,
      totalCrc: Math.round(total * (exchangeRate ?? 500)),
      perPassenger,
    };
  }, [
    destination,
    distanceKm,
    durationMinutes,
    exchangeRate,
    passengerDistances,
    passengerDurations,
    passengerOrigins,
    passengers,
    rideType,
    dynamicMultiplier,
    returnMultiplier,
    roadMultiplier,
    tollsAndFees,
  ]);

  const formatColones = (amount: number) =>
    exchangeRate ? `₡${Math.round(amount * exchangeRate).toLocaleString("es-CR")}` : "₡—";
  const formatDollars = (amount: number) => `$${amount.toFixed(2)}`;
  const formatFareAmount = (amount: number) => formatColones(amount);
  const formatFareSecondary = (amount: number) => `${formatDollars(amount)} USD`;
  const formatFareForMessage = (amount: number) =>
    language === "es"
      ? `${formatColones(amount)} CRC (${formatDollars(amount)} USD)`
      : `${formatDollars(amount)} USD (${formatColones(amount)} CRC)`;

  const updatePassengers = (nextPassengers: number) => {
    setPassengers(nextPassengers);
    setPassengerOrigins((current) =>
      Array.from({ length: nextPassengers }, (_, index) => current[index] ?? origin),
    );
    setPassengerDistances((current) =>
      Array.from({ length: nextPassengers }, (_, index) => current[index] ?? distanceKm),
    );
    setPassengerDurations((current) =>
      Array.from({ length: nextPassengers }, (_, index) => current[index] ?? durationMinutes),
    );
  };

  const submitAuth = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthSubmitting(true);
    setAuthError("");
    try {
      if (authMode === "login") {
        await signInUser(authEmail, authPassword);
        void trackAnalyticsEvent("login", { method: "email" });
      } else {
        await registerUser(authEmail, authPassword);
        void trackAnalyticsEvent("sign_up", { method: "email" });
      }
      setAuthPassword("");
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? "No se pudo completar la solicitud. Revisa tus datos e inténtalo de nuevo."
          : "Error de autenticación.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const signInGoogle = async () => {
    setAuthSubmitting(true);
    setAuthError("");
    try {
      await signInUserWithGoogle();
      void trackAnalyticsEvent("login", { method: "google" });
    } catch {
      setAuthError(
        language === "es"
          ? "No se pudo iniciar sesión con Google. Verifica el dominio autorizado en Firebase."
          : "Google sign-in failed. Verify the authorized domain in Firebase.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const requestPhoneCode = async () => {
    setAuthSubmitting(true);
    setAuthError("");
    try {
      const verification = await sendPhoneCode(authPhone, "turavia-phone-recaptcha");
      setPhoneVerification(verification);
    } catch {
      setAuthError(
        language === "es"
          ? "No se pudo enviar el código. Usa el formato internacional, por ejemplo +50688888888."
          : "The code could not be sent. Use international format, for example +50688888888.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const verifyPhoneCode = async () => {
    if (!phoneVerification) return;
    setAuthSubmitting(true);
    setAuthError("");
    try {
      await confirmPhoneCode(phoneVerification, authCode);
      void trackAnalyticsEvent(authMode === "login" ? "login" : "sign_up", {
        method: "phone",
      });
      setAuthCode("");
      setPhoneVerification(null);
    } catch {
      setAuthError(
        language === "es"
          ? "El código no es válido o ya expiró."
          : "The code is invalid or expired.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const scheduleTrip = () => {
    const label = `${scheduleDate} · ${scheduleTime} · ${origin} → ${destination}`;
    setScheduledTrips((current) => (current.includes(label) ? current : [...current, label]));
    setTiming("schedule");
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openWhatsApp = (tourName?: string, tourPayment?: "cash" | "card") => {
    const isSpanish = language === "es";
    const message = tourName
      ? isSpanish
        ? `Hola TuraVía, me gustaría reservar el tour ${tourName}.\n\nMétodo de pago: ${tourPayment === "card" ? "Tarjeta" : "Efectivo"}\n\n¿Podrían ayudarme con disponibilidad y próximos pasos?`
        : `Hello TuraVía, I would like to book the ${tourName} tour.\n\nPayment method: ${tourPayment === "card" ? "Card" : "Cash"}\n\nCould you help me with availability and next steps?`
      : isSpanish
        ? `Hola TuraVía, me gustaría reservar un traslado.\n\nOrigen: ${origin}\nDestino: ${destination}\n${
            rideType === "shared"
              ? `Orígenes por pasajero hacia ${destination}:\n${passengerOrigins
                  .slice(0, passengers)
                  .map((item, index) => `Pasajero ${index + 1}: ${item} → ${destination}`)
                  .join("\n")}`
              : ""
          }\nTipo: ${rideType === "private" ? "Privado" : "Compartido"}\nHorario: ${timing === "now" ? "Ahora" : `${scheduleDate} · ${scheduleTime}`}\nPasajeros: ${passengers}\nPago: ${paymentMethod === "card" ? "Tarjeta" : "Efectivo"}\nTarifa estimada: ${formatFareForMessage(fare.total)}`
        : `Hello TuraVía, I would like to book a transfer.\n\nPickup: ${origin}\nDestination: ${destination}\n${
            rideType === "shared"
              ? `Passenger pickups to ${destination}:\n${passengerOrigins
                  .slice(0, passengers)
                  .map((item, index) => `Passenger ${index + 1}: ${item} → ${destination}`)
                  .join("\n")}`
              : ""
          }\nType: ${rideType === "private" ? "Private" : "Shared"}\nTiming: ${timing === "now" ? "Now" : `${scheduleDate} · ${scheduleTime}`}\nPassengers: ${passengers}\nPayment: ${paymentMethod === "card" ? "Card" : "Cash"}\nEstimated fare: ${formatFareForMessage(fare.total)}`;

    window.open(
      `https://wa.me/50663135655?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
    if (!tourName) {
      setConfirmed(true);
    }
  };

  const openHelpWhatsApp = () => {
    const message =
      language === "es"
        ? "Hola TuraVía, necesito ayuda. ¿Podrían atenderme, por favor?"
        : "Hello TuraVía, I need help. Could someone assist me, please?";

    window.open(
      `https://wa.me/50663135655?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const confirmTransferBooking = async () => {
    if (confirmed || bookingStatus === "saving") return;
    if (paymentMethod === "card" && !user) {
      setProfileOpen(true);
      setAuthError(
        language === "es"
          ? "Para pagar con tarjeta debes iniciar sesión o crear una cuenta."
          : "You must sign in or create an account to pay by card.",
      );
      return;
    }
    if (paymentMethod === "card") {
      setPaymentOpen(true);
      return;
    }
    setBookingStatus("saving");
    try {
      const result = await saveBooking({
        serviceType: "transfer",
        origin,
        destination,
        rideType,
        passengers,
        paymentMethod,
        timing,
        scheduleDate,
        scheduleTime,
        fareCrc: fare.total,
        fareUsd: exchangeRate ? fare.total / exchangeRate : null,
        distanceKm,
        durationMinutes,
        language,
        ...(user?.uid ? { userId: user.uid } : {}),
      });
      if (!result.ok) {
        setBookingStatus("error");
        return;
      }
      setCurrentReservations((items) => [
        {
          id: result.id,
          title: language === "es" ? "Traslado solicitado" : "Transfer requested",
          details: `${origin} → ${destination}`,
          status: timing === "schedule" ? "scheduled" : "requested",
        },
        ...items,
      ]);
      setConfirmed(true);
      setBookingStatus("saved");
      void trackAnalyticsEvent("booking_created", {
        service_type: "transfer",
        ride_type: rideType,
        payment_method: paymentMethod,
        booking_timing: timing,
        passengers,
        value: fare.total,
        currency: "USD",
      });
    } catch {
      setBookingStatus("error");
    }
  };

  const confirmTourBooking = async (tour: TourCard, requestedPaymentMethod = tourPaymentMethod) => {
    if (bookingStatus === "saving") return;
    if (requestedPaymentMethod === "cash" && !tourWhatsAppSelected) return;
    if (requestedPaymentMethod === "card" && (!isFirebaseAuthConfigured() || !user)) {
      setProfileOpen(true);
      setAuthError(
        language === "es"
          ? "Inicia sesión para pagar con tarjeta y continuar a Stripe Checkout."
          : "Sign in to pay by card and continue to Stripe Checkout.",
      );
      return;
    }
    setBookingStatus("saving");
    try {
      const result = await Promise.race([
        saveBooking({
          serviceType: "tour",
          tourName: tour.title,
          language,
          paymentMethod: requestedPaymentMethod,
          confirmationMethod: requestedPaymentMethod === "card" ? "card" : "whatsapp",
          ...(user?.uid ? { userId: user.uid } : {}),
        }),
        new Promise<{ ok: false; reason: "timeout" }>((resolve) =>
          window.setTimeout(() => resolve({ ok: false, reason: "timeout" }), 1800),
        ),
      ]);
      if (!result.ok) {
        setBookingStatus("error");
        if (requestedPaymentMethod === "cash") {
          openWhatsApp(tour.title, requestedPaymentMethod);
          setTourConfirmation({
            id: `WA-${Date.now()}`,
            title: tour.title,
            price: tour.price,
            method: requestedPaymentMethod,
            persisted: false,
          });
          setSelectedTour(null);
        }
        return;
      }
      setCurrentReservations((items) => [
        {
          id: result.id,
          title: tour.title,
          details:
            requestedPaymentMethod === "card"
              ? language === "es"
                ? "Pago pendiente en Stripe Checkout"
                : "Payment pending in Stripe Checkout"
              : language === "es"
                ? "Solicitud enviada por WhatsApp"
                : "Request sent through WhatsApp",
          status: "requested",
        },
        ...items,
      ]);
      void trackAnalyticsEvent("booking_created", {
        service_type: "tour",
        payment_method: requestedPaymentMethod,
        tour_name: tour.title,
        value: requestedPaymentMethod === "card" ? tour.priceUsd : tour.priceCrc,
        currency: requestedPaymentMethod === "card" ? "USD" : "CRC",
      });
      if (requestedPaymentMethod === "card" && user) {
        void trackAnalyticsEvent("begin_checkout", {
          item_name: tour.title,
          value: tour.priceUsd,
          currency: "USD",
        });
        const idToken = await user.getIdToken();
        const checkoutResponse = await fetch("/api/stripe/create-checkout-session", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            bookingId: result.id,
            tourName: tour.title,
            amountCents: Math.round((language === "es" ? tour.priceCrc : tour.priceUsd) * 100),
            currency: language === "es" ? "crc" : "usd",
            successUrl: `${window.location.origin}/?stripe=success#tour/${encodeURIComponent(tour.title)}`,
            cancelUrl: `${window.location.origin}/?stripe=cancel#tour/${encodeURIComponent(tour.title)}`,
          }),
        });
        const checkout = (await checkoutResponse.json()) as {
          checkoutUrl?: string;
          error?: string;
        };
        if (!checkoutResponse.ok || !checkout.checkoutUrl) {
          setBookingStatus("error");
          setAuthError(
            checkout.error ??
              (language === "es"
                ? "No se pudo iniciar el pago seguro. Intenta nuevamente."
                : "Secure payment could not be started. Please try again."),
          );
          return;
        }
        window.location.assign(checkout.checkoutUrl);
        return;
      }
      openWhatsApp(tour.title, requestedPaymentMethod);
      setBookingStatus("saved");
      setTourConfirmation({
        id: result.id,
        title: tour.title,
        price: tour.price,
        method: requestedPaymentMethod,
        persisted: true,
      });
      setSelectedTour(null);
    } catch {
      setBookingStatus("error");
      if (requestedPaymentMethod === "cash") {
        openWhatsApp(tour.title, requestedPaymentMethod);
        setTourConfirmation({
          id: `WA-${Date.now()}`,
          title: tour.title,
          price: tour.price,
          method: requestedPaymentMethod,
          persisted: false,
        });
        setSelectedTour(null);
      }
    }
  };

  const openTourDetail = (tour: TourCard) => {
    window.history.pushState({ tour: tour.title }, "", `#tour/${encodeURIComponent(tour.title)}`);
    void trackAnalyticsEvent("select_item", {
      item_name: tour.title,
      item_category: tour.category,
      value: tour.priceUsd,
      currency: "USD",
    });
    setTourWhatsAppSelected(true);
    setSelectedTour(tour);
  };
  const openTourCategory = (category: "activities" | "rivers" | "parks" | "beaches") => {
    const tours: Record<typeof category, TourCard> = {
      activities: {
        image: `${import.meta.env.BASE_URL}category-arenal.jpg`,
        title: language === "es" ? "Actividades en La Fortuna" : "Activities in La Fortuna",
        meta: `5 ${t.hours}`,
        distance: "12 km",
        rating: "4.9",
        category: language === "es" ? "Naturaleza · Experiencias" : "Nature · Experiences",
        summary:
          language === "es"
            ? "Volcán Arenal, aguas termales y experiencias locales para descubrir la zona con calma."
            : "Arenal Volcano, hot springs, and local experiences to discover the area at an easy pace.",
        price: "Desde ₡35.000",
        priceCrc: 35000,
        priceUsd: 70,
      },
      rivers: {
        image: riverImage,
        title: language === "es" ? "Ríos y Aventuras" : "Rivers and Adventures",
        meta: `6 ${t.hours}`,
        distance: "18 km",
        rating: "4.8",
        category: language === "es" ? "Ríos · Aire libre" : "Rivers · Outdoors",
        summary:
          language === "es"
            ? "Río Peñas Blancas, agua dulce y aventura tropical con acompañamiento local."
            : "Peñas Blancas River, freshwater, and tropical adventure with local guidance.",
        price: "Desde ₡28.000",
        priceCrc: 28000,
        priceUsd: 56,
      },
      parks: {
        image: misticoImage,
        title: language === "es" ? "Parques y Puentes Colgantes" : "Parks and Hanging Bridges",
        meta: `4 ${t.hours}`,
        distance: "24 km",
        rating: "4.9",
        category: language === "es" ? "Bosque · Aventura" : "Forest · Adventure",
        summary:
          language === "es"
            ? "Senderos protegidos y puentes suspendidos para observar el bosque y su biodiversidad."
            : "Protected trails and suspended bridges to experience the forest and its biodiversity.",
        price: "Desde ₡32.000",
        priceCrc: 32000,
        priceUsd: 64,
      },
      beaches: {
        image: `${import.meta.env.BASE_URL}category-playas.jpg`,
        title: language === "es" ? "Playas" : "Beaches",
        meta: `10 ${t.hours}`,
        distance: "86 km",
        rating: "4.8",
        category: language === "es" ? "Costa · Día completo" : "Coast · Full day",
        summary:
          language === "es"
            ? "Una escapada a la costa del Pacífico con traslado cómodo desde La Fortuna."
            : "A Pacific coast escape with a comfortable transfer from La Fortuna.",
        price: "Desde ₡45.000",
        priceCrc: 45000,
        priceUsd: 90,
      },
    };
    setTourPickerOpen(false);
    setFeatureTransition("exit");
    window.history.replaceState({}, "", window.location.pathname + window.location.search);
    setSelectedFeature(null);
    window.setTimeout(() => openTourDetail(tours[category]), 180);
  };

  const closeTourDetail = () => {
    if (window.location.hash.startsWith("#tour/")) window.history.back();
    else setSelectedTour(null);
  };

  const openArticleDetail = (article: BlogArticle) => {
    window.history.pushState({ blog: article.slug }, "", `#blog/${article.slug}`);
    setSelectedArticle(article);
  };

  const closeArticleDetail = () => {
    if (window.location.hash.startsWith("#blog/")) window.history.back();
    else setSelectedArticle(null);
  };

  const openBookingPage = () => {
    window.history.pushState({ booking: true }, "", "#booking");
    setBookingPageOpen(true);
    setSelectedFeature(null);
    setTourPickerOpen(false);
  };

  const closeBookingPage = () => {
    if (window.location.hash === "#booking") window.history.back();
    else setBookingPageOpen(false);
  };

  const goHome = () => {
    setActiveNav("home");
    setSelectedTour(null);
    setSelectedArticle(null);
    setSelectedFeature(null);
    setBookingPageOpen(false);
    setProfileOpen(false);
    setTourPickerOpen(false);
    setDestinationSearchOpen(false);
    setTourConfirmation(null);
    setFeatureTransition("enter");
    window.history.replaceState({}, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openFeatureDetail = (feature: FeatureKey) => {
    window.history.pushState({ feature }, "", `#feature/${feature}`);
    setFeatureTransition("enter");
    setSelectedFeature(feature);
  };

  const closeFeatureDetail = useCallback(() => {
    if (!selectedFeature) return;
    setFeatureTransition("exit");
    if (window.location.hash.startsWith("#feature/")) {
      window.setTimeout(() => window.history.back(), 260);
    } else {
      window.setTimeout(() => setSelectedFeature(null), 260);
    }
  }, [selectedFeature]);

  const openDestinationSearch = () => {
    setDestinationQuery("");
    setDestinationSearchOpen(true);
  };

  const closeDestinationSearch = () => setDestinationSearchOpen(false);

  const selectDestination = (place: string) => {
    setDestination(place);
    closeDestinationSearch();
  };

  const continueFromFeature = (feature: FeatureKey) => {
    if (feature === "booking") {
      setTourPickerOpen(true);
      return;
    }
    if (feature === "ride") {
      closeFeatureDetail();
      window.setTimeout(openBookingPage, 280);
      return;
    }
    if (feature === "promotion") {
      openWhatsApp();
      return;
    }
    closeFeatureDetail();
    window.setTimeout(openBookingPage, 280);
  };

  const featureContent = selectedFeature ? getFeatureContent(selectedFeature, language) : null;
  const FeatureIcon = selectedFeature ? getFeatureIcon(selectedFeature) : Star;
  const blogArticle: BlogArticle =
    language === "es"
      ? {
          slug: "primer-dia-en-arenal",
          image: `${import.meta.env.BASE_URL}category-arenal.jpg`,
          category: "Guía local · Arenal",
          readTime: "5 min de lectura",
          title: "Tu primer día en Arenal: una ruta sencilla desde La Fortuna",
          excerpt:
            "Una guía práctica para combinar paisaje volcánico, agua dulce y tiempo suficiente para disfrutar sin correr.",
          paragraphs: [
            "La Fortuna funciona mejor cuando dejas espacio para mirar alrededor. Para un primer día, empieza con una salida tranquila desde el centro y reserva la mañana para conocer el entorno del Volcán Arenal.",
            "Después de caminar, una parada junto al río o una visita a aguas termales permite bajar el ritmo. Lleva zapatos con buen agarre, una capa ligera para la lluvia y agua; el clima puede cambiar rápido cerca del bosque.",
            "Si quieres aprovechar mejor el tiempo, coordina el traslado con anticipación. Así puedes concentrarte en la experiencia, elegir entre un viaje privado o compartido y terminar el día de regreso en La Fortuna sin preocuparte por la ruta.",
          ],
        }
      : {
          slug: "first-day-in-arenal",
          image: `${import.meta.env.BASE_URL}category-arenal.jpg`,
          category: "Local guide · Arenal",
          readTime: "5 min read",
          title: "Your first day around Arenal: an easy route from La Fortuna",
          excerpt:
            "A practical guide to combining volcanic scenery, fresh water, and enough time to enjoy the day without rushing.",
          paragraphs: [
            "La Fortuna is best experienced with room to look around. On your first day, start with a relaxed departure from town and use the morning to discover the landscape around Arenal Volcano.",
            "After a walk, a riverside stop or a hot-springs visit is a good way to slow down. Bring shoes with reliable grip, a light rain layer, and water; weather can change quickly near the forest.",
            "To make the most of your time, coordinate your transfer in advance. That lets you focus on the experience, choose a private or shared ride, and return to La Fortuna without worrying about the route.",
          ],
        };
  const safetyArticle: BlogArticle =
    language === "es"
      ? {
          slug: "traslados-seguros-costa-rica",
          image: `${import.meta.env.BASE_URL}category-rios.jpg`,
          category: "Consejos de viaje · Costa Rica",
          readTime: "4 min de lectura",
          title: "Consejos para traslados seguros en Costa Rica",
          excerpt:
            "Qué revisar antes de salir, cómo coordinar tu recogida y cómo viajar con más tranquilidad entre destinos.",
          paragraphs: [
            "Antes de confirmar un traslado, verifica el punto exacto de recogida, el destino y el horario. Compartir referencias como el nombre del hotel, una entrada principal o un punto conocido ayuda a que el encuentro sea claro para ambas partes.",
            "Viaja con tus pertenencias importantes contigo y confirma quién realizará el servicio. En trayectos largos, usa el cinturón de seguridad, informa si llevas equipaje especial y evita cambiar el destino durante el camino sin coordinarlo primero.",
            "En Costa Rica el clima y las condiciones de algunas carreteras pueden cambiar rápido. Deja margen para lluvia, tráfico o caminos de lastre, y conserva a mano el contacto del operador para avisar cualquier cambio de horario.",
          ],
        }
      : {
          slug: "safe-transfers-costa-rica",
          image: `${import.meta.env.BASE_URL}category-rios.jpg`,
          category: "Travel tips · Costa Rica",
          readTime: "4 min read",
          title: "Tips for safer transfers in Costa Rica",
          excerpt:
            "What to check before departure, how to coordinate pickup, and how to travel between destinations with greater peace of mind.",
          paragraphs: [
            "Before confirming a transfer, verify the exact pickup point, destination, and time. Sharing details such as the hotel name, main entrance, or a recognizable landmark makes the meeting clear for everyone.",
            "Keep important belongings with you and confirm who will operate the service. On longer trips, wear your seat belt, mention special luggage, and avoid changing the destination on the road without coordinating first.",
            "Weather and road conditions can change quickly in Costa Rica. Leave room for rain, traffic, or gravel roads, and keep the operator's contact available so you can report any schedule change.",
          ],
        };
  const tourismArticle: BlogArticle =
    language === "es"
      ? {
          slug: "mejores-lugares-cerca-de-la-fortuna",
          image: `${import.meta.env.BASE_URL}category-parques.jpg`,
          category: "Guía de destinos · La Fortuna",
          readTime: "6 min de lectura",
          title: "Los mejores lugares turísticos cerca de La Fortuna",
          excerpt:
            "Una selección de volcanes, cataratas, puentes colgantes y aguas termales para planear tu próxima escapada.",
          paragraphs: [
            "El Volcán Arenal es el punto de partida ideal para conocer la zona. Sus miradores y senderos permiten apreciar el paisaje volcánico, el lago y la selva que rodea a La Fortuna; elige un recorrido acorde con el tiempo y el clima del día.",
            "La Catarata Río Fortuna y los puentes colgantes de Mistico ofrecen dos formas distintas de disfrutar la naturaleza. La primera combina sendero y agua dulce, mientras que la segunda permite caminar entre el bosque y observar la vida silvestre desde las alturas.",
            "Para terminar el día, las aguas termales son una opción relajante después de caminar. Si cuentas con más tiempo, puedes organizar una excursión de día completo hacia Río Celeste o los parques nacionales de la región, coordinando el traslado con anticipación.",
          ],
        }
      : {
          slug: "best-places-near-la-fortuna",
          image: `${import.meta.env.BASE_URL}category-parques.jpg`,
          category: "Destination guide · La Fortuna",
          readTime: "6 min read",
          title: "The best places to visit near La Fortuna",
          excerpt:
            "A selection of volcano views, waterfalls, hanging bridges, and hot springs for your next getaway.",
          paragraphs: [
            "Arenal Volcano is the ideal starting point for exploring the area. Its viewpoints and trails reveal volcanic scenery, the lake, and the rainforest around La Fortuna; choose a route that matches the day's time and weather.",
            "La Fortuna Waterfall and Mistico Hanging Bridges offer two different ways to enjoy nature. The waterfall combines a forest trail with fresh water, while the bridges let you walk through the canopy and observe wildlife from above.",
            "To finish the day, hot springs are a relaxing option after a hike. With more time, plan a full-day excursion to Río Celeste or one of the region's national parks, coordinating your transfer in advance.",
          ],
        };
  useEffect(() => {
    const syncArticleHash = () => {
      const hash = window.location.hash;
      if (hash === "#blog/primer-dia-en-arenal" || hash === "#blog/first-day-in-arenal") {
        setSelectedArticle(blogArticle);
      } else if (
        hash === "#blog/traslados-seguros-costa-rica" ||
        hash === "#blog/safe-transfers-costa-rica"
      ) {
        setSelectedArticle(safetyArticle);
      } else if (
        hash === "#blog/mejores-lugares-cerca-de-la-fortuna" ||
        hash === "#blog/best-places-near-la-fortuna"
      ) {
        setSelectedArticle(tourismArticle);
      }
    };
    syncArticleHash();
    window.addEventListener("hashchange", syncArticleHash);
    return () => window.removeEventListener("hashchange", syncArticleHash);
    // The article is static content; this effect only restores a shared deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);
  const destinationSuggestions = localPlaceSuggestions.filter((place) =>
    place.toLocaleLowerCase().includes(destinationQuery.trim().toLocaleLowerCase()),
  );
  const locationLabel = (
    currentLocation ??
    (locationStatus === "locating"
      ? language === "es"
        ? "BUSCANDO UBICACIÓN..."
        : "SEARCHING FOR LOCATION..."
      : language === "es"
        ? "UBICACIÓN ACTUAL"
        : "CURRENT LOCATION")
  ).toLocaleUpperCase(language === "es" ? "es-CR" : "en-US");

  useEffect(() => {
    const syncBookingHash = () => setBookingPageOpen(window.location.hash === "#booking");
    window.addEventListener("hashchange", syncBookingHash);
    window.addEventListener("popstate", syncBookingHash);
    return () => {
      window.removeEventListener("hashchange", syncBookingHash);
      window.removeEventListener("popstate", syncBookingHash);
    };
  }, []);

  const finalReserveBanner = (
    <aside
      className="final-reserve-banner"
      aria-label={language === "es" ? "Reserva rápida" : "Quick booking"}
    >
      <div className="min-w-0">
        <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          TuraVía · {language === "es" ? "TOURS Y VIAJES" : "TOURS & RIDES"}
        </p>
        <p className="mt-0.5 text-sm font-bold text-foreground">
          {formatColones(fare.total)}{" "}
          <span className="text-[10px] font-medium text-muted-foreground">
            / {language === "es" ? "persona" : "person"}
          </span>
        </p>
      </div>
      <button
        type="button"
        onClick={openBookingPage}
        className="shrink-0 rounded-xl bg-[#f47b20] px-4 py-2.5 text-xs font-bold text-white shadow-[0_3px_0_rgba(153,67,12,0.22)] transition-transform active:scale-[0.97]"
      >
        {language === "es" ? "Reservar ahora" : "Book now"}
      </button>
    </aside>
  );

  if (activeRole === "driver" && driverRoleAvailable && user) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <div className="fixed right-4 top-4 z-30 flex items-center gap-2 rounded-full bg-card/95 px-3 py-2 text-xs shadow-lg ring-1 ring-border backdrop-blur">
          <span className="hidden max-w-[180px] truncate sm:inline">
            {user.email ?? user.phoneNumber}
          </span>
          <span className="rounded-full bg-leaf/20 px-2 py-1 font-bold text-leaf-ink">
            Conductor
          </span>
          <button
            type="button"
            onClick={() => setActiveRole("client")}
            className="font-bold text-muted-foreground hover:text-foreground"
          >
            {language === "es" ? "Cliente" : "Client"}
          </button>
        </div>
        <DriverDashboardContent user={user} />
      </div>
    );
  }

  return (
    <main
      className="app-shell min-h-screen text-foreground selection:bg-accent selection:text-accent-foreground"
      style={
        {
          "--arenal-background": `url("${import.meta.env.BASE_URL}arenal-background-light.jpg")`,
        } as CSSProperties
      }
    >
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_0%_0%,color-mix(in_oklab,var(--leaf)_10%,transparent)_0%,transparent_48%)]" />
      <div
        className={`relative mx-auto min-h-screen w-full max-w-[430px] px-6 pb-32 pt-6 lg:max-w-6xl lg:px-10 ${bookingPageOpen ? "booking-page-open" : ""}`}
      >
        <header className="top-header rise flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="brand-flag flex min-w-[10.5rem] items-center justify-center rounded-full px-3 py-2 text-primary-foreground shadow-[0_4px_0_rgba(9,35,26,0.45),0_8px_16px_rgba(9,35,26,0.2)] ring-1 ring-white/25">
              <span
                className="whitespace-nowrap text-center font-display text-[clamp(0.56rem,2.1vw,0.72rem)] font-extrabold leading-none tracking-[0.01em] text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]"
                aria-label="TuraVía"
              >
                TuraVía
              </span>
            </div>
            <div
              className="flex h-7 w-[8rem] max-w-[8rem] min-w-0 shrink-0 items-center gap-1.5 overflow-hidden leading-tight"
              aria-live="polite"
            >
              <span
                className="relative grid size-4 shrink-0 place-items-center text-leaf-ink"
                aria-label={
                  locationStatus === "locating"
                    ? language === "es"
                      ? "Actualizando ubicación en tiempo real"
                      : "Updating location in real time"
                    : language === "es"
                      ? "Ubicación actualizada"
                      : "Location updated"
                }
              >
                <MapPin className="size-3.5" aria-hidden="true" />
              </span>
              <p className="min-w-0 flex-1 truncate text-[9px] font-semibold tracking-[0.03em] text-foreground/70">
                {locationLabel}
              </p>
            </div>
          </div>
          <div
            className="flex rounded-full bg-jungle/85 p-1 ring-1 ring-white/20"
            aria-label="Language"
          >
            {(["es", "en"] as const).map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase transition-colors ${language === lang ? "bg-leaf text-leaf-foreground" : "text-white/75"}`}
              >
                {lang}
              </button>
            ))}
          </div>
        </header>

        {mode === "transfers" && (
          <section
            className="reference-shortcuts rise mt-5"
            aria-label={language === "es" ? "Accesos rápidos" : "Quick actions"}
          >
            <div className="reference-location">
              <MapPin className="size-4" />
              <span>{origin || (language === "es" ? "Ubicación actual" : "Current location")}</span>
            </div>
            <div className="reference-shortcut-row">
              {[
                {
                  key: "food" as const,
                  label: language === "es" ? "Alimentos" : "Food",
                  icon: Utensils,
                  tone: "orange",
                },
                {
                  key: "ride" as const,
                  label: language === "es" ? "Viaje" : "Ride",
                  icon: Plane,
                  tone: "blue",
                },
                {
                  key: "send" as const,
                  label: language === "es" ? "Enviar artículos" : "Send items",
                  icon: Package,
                  tone: "green",
                },
                {
                  key: "motorbike" as const,
                  label: "Express",
                  icon: Bike,
                  tone: "amber",
                },
                {
                  key: "booking" as const,
                  label: language === "es" ? "Reserva" : "Booking",
                  icon: CalendarDays,
                  tone: "purple",
                },
              ].map(({ key, label, icon: Icon, tone }) => (
                <button
                  key={label}
                  type="button"
                  className={`reference-shortcut reference-shortcut-${tone}`}
                  onClick={() => (key === "booking" ? openBookingPage() : openFeatureDetail(key))}
                >
                  <span className="reference-shortcut-icon">
                    <Icon className="size-6" />
                  </span>
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <button type="button" className="reference-search" onClick={openDestinationSearch}>
              <Search className="size-7 shrink-0" />
              <span>{language === "es" ? "¿A dónde vas?" : "Where are you going?"}</span>
              <span className="reference-search-action">
                <CalendarDays className="size-4" />
                {timing === "now"
                  ? language === "es"
                    ? "Ahora"
                    : "Now"
                  : language === "es"
                    ? "Programado"
                    : "Scheduled"}
              </span>
            </button>
            <div
              className="home-category-tabs"
              aria-label={language === "es" ? "Categorías" : "Categories"}
            >
              {(
                [
                  ["tours", language === "es" ? "Tours" : "Tours"],
                  ["transfers", language === "es" ? "Transporte" : "Transport"],
                  ["experiences", language === "es" ? "Experiencias" : "Experiences"],
                ] as const
              ).map(([category, label]) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => {
                    if (category === "transfers") {
                      setMode("transfers");
                      openBookingPage();
                    } else {
                      setMode("tours");
                      scrollToSection("tours");
                    }
                  }}
                  className={`home-category-tab ${category === "transfers" ? "is-secondary" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}

        <div
          className={`lg:gap-16 ${mode === "transfers" && !bookingPageOpen ? "lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(390px,0.72fr)]" : "lg:block"}`}
        >
          <div>
            {mode === "transfers" && !bookingPageOpen && (
              <section
                className="promo-banner rise mt-4"
                aria-label={language === "es" ? "Promoción" : "Promotion"}
                role="button"
                tabIndex={0}
                onClick={() => openFeatureDetail("promotion")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openFeatureDetail("promotion");
                  }
                }}
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em]">
                    {language === "es" ? "Promoción local" : "Local promotion"}
                  </p>
                  <h2 className="mt-1 font-display text-[22px] leading-tight">Pizza La Fortuna</h2>
                  <p className="mt-1 text-sm font-bold">
                    {language === "es" ? "2x1 · desde ₡9.990" : "2-for-1 · from ₡9,990"}
                  </p>
                  <p className="mt-1 text-[11px] opacity-80">
                    {language === "es"
                      ? "Consulta disponibilidad local"
                      : "Ask about local availability"}
                  </p>
                </div>
                <div className="promo-pizza" aria-hidden="true">
                  🍕
                </div>
              </section>
            )}

            {mode === "transfers" && (
              <section className="fare-card experience-panel rise mt-3 overflow-hidden rounded-[28px] p-4 ring-1 ring-border [animation-delay:140ms]">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-panel-muted-foreground">
                    {t.estimate}
                  </p>
                  <ShieldCheck className="size-5 text-leaf" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <p className="font-display text-[38px] leading-none">
                    {formatFareAmount(fare.total)}
                  </p>
                  <p className="text-xs text-panel-muted-foreground">
                    {language === "es" ? "CRC" : "USD"}
                  </p>
                </div>
                <p className="mt-1 text-sm font-semibold text-panel-muted-foreground">
                  {formatFareSecondary(fare.total)}
                </p>
                <p className="mt-1 text-[10px] text-panel-muted-foreground">
                  {exchangeRate
                    ? `${t.exchangeSource}: ₡${exchangeRate.toLocaleString("es-CR")} / USD`
                    : t.exchangeLoading}
                </p>
              </section>
            )}

            {mode === "transfers" && (
              <section
                className="route-stats mt-3 grid grid-cols-4 gap-2"
                aria-label={language === "es" ? "Resumen de servicio" : "Service summary"}
              >
                {[
                  ["4,9", language === "es" ? "Valoración" : "Rating"],
                  ["320", language === "es" ? "Viajeros" : "Travelers"],
                  ["24 h", language === "es" ? "Respuesta" : "Response"],
                  ["0 ₡", language === "es" ? "Cancelación" : "Cancellation"],
                ].map(([value, label]) => (
                  <div
                    key={label}
                    className="rounded-xl bg-white px-2 py-2.5 text-center shadow-sm ring-1 ring-border"
                  >
                    <p className="text-sm font-bold text-foreground">{value}</p>
                    <p className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      {label}
                    </p>
                  </div>
                ))}
              </section>
            )}

            {mode === "transfers" ? (
              bookingPageOpen ? (
                <div className="booking-page-shell mx-auto w-full max-w-2xl rounded-[30px] bg-background p-2 sm:p-4">
                  <section className="booking-reference-panel control-relief rise mt-4 rounded-[30px] bg-surface p-4 [animation-delay:200ms]">
                    {bookingPageOpen && (
                      <div className="mb-4 flex items-center gap-3 border-b border-border pb-4">
                        <button
                          type="button"
                          onClick={closeBookingPage}
                          aria-label={language === "es" ? "Volver al inicio" : "Back to home"}
                          className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
                        >
                          <ArrowLeft className="size-4" />
                        </button>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                            {language === "es" ? "Página de reservas" : "Booking page"}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-muted-foreground">
                            {language === "es" ? "Reserva tu traslado" : "Book your transfer"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={goHome}
                          aria-label={language === "es" ? "Ir a Inicio" : "Go to Home"}
                          className="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
                        >
                          <Home className="size-4" />
                        </button>
                      </div>
                    )}
                    <h2 className="mx-auto mb-3 max-w-[13rem] rounded-full bg-jungle px-5 py-2.5 text-center font-display text-lg text-primary-foreground shadow-[0_4px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)]">
                      {language === "es" ? "Reservar Tours" : "Book Tours"}
                    </h2>
                    <div className="address-fields rounded-[24px] bg-[#edf5f8] p-3.5 text-foreground ring-1 ring-[#d9e5ea]">
                      <div className="flex items-center gap-3">
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/10"
                          aria-hidden="true"
                        >
                          <Circle className="size-3.5 text-muted-foreground" />
                        </span>
                        <label className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                            {t.origin}
                          </span>
                          <input
                            ref={originInputRef}
                            aria-label={t.origin}
                            value={origin}
                            onChange={(event) => {
                              setOrigin(event.target.value);
                              setRouteStatus("updating");
                            }}
                            list="place-suggestions"
                            className="address-input mt-1.5 min-h-12 w-full min-w-0 rounded-full bg-[#f8fbfc] px-4 py-2.5 text-sm font-semibold text-foreground outline-none"
                          />
                        </label>
                      </div>
                      <div className="my-3.5 border-t border-border" aria-hidden="true" />
                      <div className="flex items-center gap-3">
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/10"
                          aria-hidden="true"
                        >
                          <MapPin className="size-4 text-muted-foreground" />
                        </span>
                        <label className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                            {t.destination}
                          </span>
                          <input
                            ref={destinationInputRef}
                            aria-label={t.destination}
                            value={destination}
                            onChange={(event) => {
                              setDestination(event.target.value);
                              setRouteStatus("updating");
                            }}
                            list="place-suggestions"
                            className="address-input mt-1.5 min-h-12 w-full min-w-0 rounded-full bg-[#f8fbfc] px-4 py-2.5 text-sm font-semibold text-foreground outline-none"
                          />
                        </label>
                      </div>
                    </div>
                    <datalist id="place-suggestions">
                      {localPlaceSuggestions.map((place) => (
                        <option key={place} value={place} />
                      ))}
                    </datalist>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-full bg-background p-1 ring-1 ring-border">
                      {(["private", "shared"] as const).map((value) => (
                        <button
                          key={value}
                          onClick={() => setRideType(value)}
                          className={`rounded-full py-2.5 text-[13px] font-bold ${rideType === value ? "bg-[#169bc5] text-white shadow-sm" : "bg-[#eef1f5] text-[#697180]"}`}
                        >
                          {t[value]}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-[#f8fbfc] px-3 py-2.5 ring-1 ring-[#d9e5ea]">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                          <Clock3 className="size-3.5" />
                          {timing === "now" ? t.now : t.schedule}
                        </div>
                        <button
                          onClick={() => setTiming(timing === "now" ? "schedule" : "now")}
                          className="mt-1 flex w-full items-center justify-between text-sm font-semibold"
                        >
                          {timing === "now" ? t.now : `${scheduleDate} · ${scheduleTime}`}
                          <CalendarDays className="size-4 text-leaf" />
                        </button>
                      </div>
                      <div className="rounded-2xl bg-[#f8fbfc] px-3 py-2.5 ring-1 ring-[#d9e5ea]">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                          <UsersRound className="size-3.5" />
                          {t.passengers}
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                          <button
                            aria-label="Restar pasajero"
                            onClick={() => updatePassengers(Math.max(1, passengers - 1))}
                          >
                            <Minus className="size-4" />
                          </button>
                          <span className="text-sm font-bold">{passengers}</span>
                          <button
                            aria-label="Agregar pasajero"
                            onClick={() => updatePassengers(Math.min(8, passengers + 1))}
                          >
                            <Plus className="size-4 text-leaf" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 px-1 text-[10px] leading-relaxed text-muted-foreground">
                      {language === "es"
                        ? "La fecha y hora quedan solicitadas hasta coordinar con el operador."
                        : "The date and time remain requested until coordinated with the operator."}
                    </p>
                    {timing === "schedule" && (
                      <div className="mt-3 rounded-[24px] bg-background p-3 ring-1 ring-border">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                          <CalendarDays className="size-3.5 text-leaf" />
                          {t.scheduledTrip}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <input
                            type="date"
                            value={scheduleDate}
                            min={scheduleDate}
                            onChange={(event) => setScheduleDate(event.target.value)}
                            className="rounded-full bg-surface px-3 py-2 text-sm font-semibold ring-1 ring-border outline-none"
                          />
                          <input
                            type="time"
                            value={scheduleTime}
                            onChange={(event) => setScheduleTime(event.target.value)}
                            className="rounded-full bg-surface px-3 py-2 text-sm font-semibold ring-1 ring-border outline-none"
                          />
                        </div>
                        <button
                          onClick={scheduleTrip}
                          className="mt-2 w-full rounded-full bg-leaf py-2 text-xs font-bold text-leaf-foreground transition-transform active:scale-[0.98]"
                        >
                          {t.agenda}
                        </button>
                      </div>
                    )}
                    {scheduledTrips.length > 0 && (
                      <div className="mt-3 rounded-[24px] bg-background p-3 ring-1 ring-border">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                            {t.agenda}
                          </p>
                          <span className="rounded-full bg-leaf/15 px-2 py-1 text-[10px] font-bold text-leaf">
                            {scheduledTrips.length}
                          </span>
                        </div>
                        <div className="mt-2 space-y-2">
                          {scheduledTrips.map((trip, index) => (
                            <div
                              key={`${trip}-${index}`}
                              className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 text-xs font-semibold"
                            >
                              <CalendarDays className="size-3.5 shrink-0 text-leaf" />
                              <span className="min-w-0 flex-1 truncate">{trip}</span>
                              <button
                                type="button"
                                aria-label={`${t.remove}: ${trip}`}
                                title={t.remove}
                                onClick={() =>
                                  setScheduledTrips((current) =>
                                    current.filter((_, itemIndex) => itemIndex !== index),
                                  )
                                }
                                className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {rideType === "shared" && (
                      <div className="mt-3 rounded-2xl bg-background p-3 ring-1 ring-border">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                          <MapPin className="size-3.5 text-leaf" />
                          {language === "es" ? "Orígenes de pasajeros" : "Passenger pickups"}
                        </div>
                        <div className="mt-2 space-y-2">
                          {Array.from({ length: passengers }, (_, index) => (
                            <div key={index} className="space-y-1">
                              <label className="block">
                                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                  {t.pickupShort} {index + 1}
                                </span>
                                <input
                                  value={passengerOrigins[index] ?? ""}
                                  onChange={(event) =>
                                    setPassengerOrigins((current) =>
                                      current.map((item, itemIndex) =>
                                        itemIndex === index ? event.target.value : item,
                                      ),
                                    )
                                  }
                                  placeholder={origin}
                                  className="mt-0.5 w-full rounded-full bg-surface px-3 py-2 text-sm font-semibold outline-none ring-1 ring-border"
                                />
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="mt-3 rounded-2xl bg-[#f8fbfc] p-1 ring-1 ring-[#d9e5ea]">
                      <p className="px-3 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                        {t.payment}
                      </p>
                      <div className="mt-1 grid grid-cols-2 gap-1">
                        {(["cash", "card"] as const).map((method) => (
                          <button
                            key={method}
                            disabled={confirmed}
                            onClick={() => {
                              setPaymentMethod(method);
                              if (method === "card") {
                                if (!user) {
                                  setProfileOpen(true);
                                  setAuthError(
                                    language === "es"
                                      ? "Para pagar con tarjeta debes iniciar sesión o crear una cuenta."
                                      : "You must sign in or create an account to pay by card.",
                                  );
                                } else {
                                  setPaymentOpen(true);
                                }
                              }
                            }}
                            className={`rounded-xl py-2.5 text-sm font-bold transition-colors ${paymentMethod === method ? "bg-[#169bc5] text-white" : "bg-[#eef1f5] text-[#697180]"} ${confirmed ? "cursor-not-allowed opacity-60" : ""}`}
                          >
                            {method === "card" ? t.card : t.cash}
                          </button>
                        ))}
                      </div>
                      {confirmed && (
                        <p className="px-3 pb-2 pt-1 text-[10px] font-semibold text-muted-foreground">
                          {t.paymentLocked}
                        </p>
                      )}
                    </div>
                    {confirmed && (
                      <div
                        className="mt-3 flex items-start gap-2 rounded-2xl bg-[#e8f4f8] p-3 text-xs text-primary ring-1 ring-[#b9d9e4]"
                        role="status"
                      >
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-leaf" />
                        <div>
                          <p className="font-bold">{t.confirmedTitle}</p>
                          <p className="mt-0.5 text-muted-foreground">{t.confirmedBody}</p>
                        </div>
                      </div>
                    )}
                    <button
                      onClick={() => void confirmTransferBooking()}
                      className="confirm-booking-button mt-4 w-full rounded-full bg-[#169bc5] py-3.5 text-sm font-bold text-white transition-transform active:scale-[0.98]"
                    >
                      {bookingStatus === "saving"
                        ? language === "es"
                          ? "Guardando reserva…"
                          : "Saving booking…"
                        : confirmed
                          ? language === "es"
                            ? "Solicitud confirmada"
                            : "Request confirmed"
                          : language === "es"
                            ? "Confirmar reserva"
                            : "Confirm booking"}
                    </button>
                    {bookingStatus === "saved" && (
                      <p className="mt-2 text-center text-xs text-leaf">
                        {language === "es"
                          ? "Reserva guardada y enviada al panel del conductor."
                          : "Booking saved and sent to the driver panel."}
                      </p>
                    )}
                    {bookingStatus === "error" && (
                      <div className="mt-2 space-y-2">
                        <p className="text-center text-xs text-amber-200">
                          {language === "es"
                            ? "No se pudo guardar ahora. Puedes enviarla por WhatsApp como respaldo."
                            : "It could not be saved now. You can send it by WhatsApp as a fallback."}
                        </p>
                        <button
                          onClick={() => openWhatsApp()}
                          className="w-full rounded-2xl border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-white"
                        >
                          {language === "es" ? "Enviar por WhatsApp" : "Send by WhatsApp"}
                        </button>
                      </div>
                    )}
                  </section>
                </div>
              ) : null
            ) : (
              <section className="rise mt-4 rounded-[30px] bg-surface p-5 shadow-xl shadow-primary/10 ring-1 ring-border">
                <Compass className="size-7 text-leaf" />
                <h2 className="mt-3 font-display text-2xl">{t.escapes}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {language === "es"
                    ? "Elija una experiencia con transporte y acompañamiento bilingüe incluidos."
                    : "Choose an experience with transport and bilingual assistance included."}
                </p>
                <button
                  onClick={openBookingPage}
                  className="mt-5 w-full rounded-2xl bg-jungle py-4 text-sm font-bold text-primary-foreground transition-transform active:scale-[0.98]"
                >
                  {t.explore}
                </button>
              </section>
            )}
          </div>

          <div>
            <section
              id="tours"
              className="experience-panel mt-10 scroll-mt-6 rounded-[30px] p-4 ring-1 ring-border"
            >
              <div className="mb-4">
                <div>
                  <div className="flex items-center gap-2 text-leaf">
                    <span className="size-1.5 rounded-full bg-leaf" />
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em]">{t.curation}</p>
                  </div>
                  <h2 className="mt-1 font-display text-[22px] text-white">
                    {language === "es" ? "Experiencias Locales" : "Local Experiences"}
                  </h2>
                </div>
              </div>
              <p className="mb-3 text-sm leading-relaxed text-white/80">
                {language === "es"
                  ? "Descubre experiencias locales y escapadas por Costa Rica: playas, parques nacionales, ríos y bosque tropical."
                  : "Discover local experiences and Costa Rica escapes: beaches, national parks, rivers, and tropical forest."}
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    image: `${import.meta.env.BASE_URL}reference-arenal.jpg`,
                    title: language === "es" ? "Arenal Volcano Tour" : "Arenal Volcano Tour",
                    meta: "12 min",
                    rating: "4.9",
                    category: language === "es" ? "Naturaleza · Tour" : "Nature · Tour",
                    summary:
                      language === "es"
                        ? "Caminata guiada por bosque tropical, vistas del volcán y una experiencia tranquila cerca del Arenal."
                        : "A guided walk through tropical forest, volcano views, and a relaxed experience near Arenal.",
                    distance: "5.2 km",
                    price: "₡22.500",
                    priceCrc: 22500,
                    priceUsd: 45,
                  },
                  {
                    image: `${import.meta.env.BASE_URL}reference-waterfall.jpg`,
                    title: language === "es" ? "La Fortuna Waterfall" : "La Fortuna Waterfall",
                    meta: "8 min",
                    rating: "4.9",
                    category: language === "es" ? "Naturaleza · Agua" : "Nature · Water",
                    summary:
                      language === "es"
                        ? "Descubre la catarata de La Fortuna con traslado cómodo y tiempo para disfrutar el sendero y el agua."
                        : "Discover La Fortuna Waterfall with comfortable transport and time for the trail and fresh water.",
                    distance: "3.8 km",
                    price: "₡22.500",
                    priceCrc: 22500,
                    priceUsd: 45,
                  },
                ].map((tour) => (
                  <article
                    key={tour.title}
                    role="button"
                    tabIndex={0}
                    onClick={() => openTourDetail(tour)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openTourDetail(tour);
                      }
                    }}
                    className="experience-card unified-card-surface flex min-h-[390px] w-full cursor-pointer flex-col overflow-hidden rounded-[24px] bg-white text-foreground shadow-xl ring-1 ring-white/20 outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-leaf"
                  >
                    <img
                      src={tour.image}
                      alt={tour.title}
                      width={1024}
                      height={768}
                      loading="lazy"
                      className="h-44 w-full object-cover"
                    />
                    <div className="flex min-h-0 flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.12em] text-leaf-ink">
                        <span>{tour.category}</span>
                        <span>
                          {tour.meta} · {tour.distance}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-xl leading-tight">{tour.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {tour.summary}
                      </p>
                      <div className="mt-3 flex items-center justify-between text-sm">
                        <span className="font-bold text-leaf-ink">{tour.price}</span>
                        <span className="flex items-center gap-1 rounded-md bg-background px-2 py-1 font-bold text-foreground">
                          <Star className="size-3 fill-current" />
                          {tour.rating}
                        </span>
                      </div>
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          openTourDetail(tour);
                        }}
                        className="card-cta mt-auto w-full rounded-2xl bg-leaf py-3 text-sm font-bold text-leaf-foreground shadow-[0_3px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)]"
                      >
                        {language === "es" ? "Seleccionar Tour" : "Select Tour"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section
              id="reviews"
              className="experience-panel rise mt-5 rounded-[30px] p-4 ring-1 ring-border [animation-delay:320ms]"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-leaf">
                    <span className="size-1.5 rounded-full bg-leaf" />
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em]">
                      {t.reviewsEyebrow}
                    </p>
                  </div>
                  <h2 className="mt-1 font-display text-[22px] text-white">{t.reviewsTitle}</h2>
                </div>
                <Star className="mt-1 size-5 shrink-0 fill-leaf text-leaf" aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-white/80">{t.reviewsIntro}</p>

              <div className="review-summary mt-4 rounded-[22px] bg-white p-4 text-foreground shadow-sm ring-1 ring-border">
                <div className="flex items-center gap-4">
                  <div className="shrink-0 text-center">
                    <p className="font-display text-4xl font-bold leading-none">4,9</p>
                    <div
                      className="mt-2 flex justify-center gap-0.5 text-amber-500"
                      aria-label="4.9 de 5 estrellas"
                    >
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Star key={index} className="size-3 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                    <p className="mt-1 text-[10px] font-semibold text-muted-foreground">
                      128 reseñas
                    </p>
                  </div>
                  <div
                    className="min-w-0 flex-1 space-y-1.5"
                    aria-label={
                      language === "es" ? "Distribución de reseñas" : "Review distribution"
                    }
                  >
                    {[5, 4, 3, 2, 1].map((score, index) => (
                      <div
                        key={score}
                        className="flex items-center gap-2 text-[10px] text-muted-foreground"
                      >
                        <span className="w-2 text-right">{score}</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-orange-400"
                            style={{ width: `${[92, 8, 2, 1, 0.5][index]}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-3 lg:grid-cols-3">
                {[
                  {
                    quote:
                      language === "es"
                        ? "Increíble experiencia, súper organizada y el guía muy amable."
                        : "Incredible experience, very organized, and the guide was so kind.",
                    name: language === "es" ? "María L." : "Maria L.",
                    detail: language === "es" ? "Arenal Volcano Tour" : "Arenal Volcano Tour",
                  },
                  {
                    quote:
                      language === "es"
                        ? "El volcán fue impresionante, 100% recomendable."
                        : "The volcano was impressive, 100% recommended.",
                    name: language === "es" ? "James K." : "James K.",
                    detail: language === "es" ? "Arenal Volcano Tour" : "Arenal Volcano Tour",
                  },
                  {
                    quote:
                      language === "es"
                        ? "La reserva por WhatsApp fue sencilla y el servicio se sintió cercano desde el primer mensaje."
                        : "Booking through WhatsApp was simple, and the service felt personal from the first message.",
                    name: language === "es" ? "Familia viajera" : "Traveling family",
                    detail: language === "es" ? "Tour y traslado" : "Tour and transfer",
                  },
                ].map((review) => (
                  <article
                    key={review.name}
                    className="review-card unified-card-surface flex min-h-[190px] flex-col rounded-[22px] bg-black/25 p-4 ring-1 ring-white/10"
                  >
                    <div className="flex items-center gap-1 text-leaf" aria-label="5 estrellas">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Star key={index} className="size-3.5 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-white/90">“{review.quote}”</p>
                    <div className="mt-auto pt-4">
                      <p className="text-xs font-bold text-white">{review.name}</p>
                      <p className="mt-1 text-[11px] text-white/65">{review.detail}</p>
                    </div>
                  </article>
                ))}
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-white/60">{t.reviewDisclosure}</p>
            </section>

            <section
              id="blog"
              className="experience-panel rise mt-5 rounded-[30px] p-4 ring-1 ring-border [animation-delay:380ms]"
            >
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-leaf">
                    <span className="size-1.5 rounded-full bg-leaf" />
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em]">
                      {language === "es" ? "Blog local" : "Local blog"}
                    </p>
                  </div>
                  <h2 className="mt-1 font-display text-[22px] text-white">
                    {language === "es" ? "Notas para tu viaje" : "Notes for your trip"}
                  </h2>
                </div>
                <Compass className="size-5 text-leaf" aria-hidden="true" />
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {[blogArticle, safetyArticle, tourismArticle].map((article) => (
                  <article
                    key={article.slug}
                    className="blog-card unified-card-surface overflow-hidden rounded-[24px] bg-white text-foreground shadow-xl ring-1 ring-white/20"
                  >
                    <img
                      src={article.image}
                      alt={article.title}
                      width={1024}
                      height={768}
                      loading="lazy"
                      className="h-44 w-full object-cover"
                    />
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.12em] text-leaf-ink">
                        <span>{article.category}</span>
                        <span>{article.readTime}</span>
                      </div>
                      <h3 className="mt-2 font-display text-xl leading-tight">{article.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {article.excerpt}
                      </p>
                      <button
                        type="button"
                        onClick={() => openArticleDetail(article)}
                        className="card-cta mt-4 w-full rounded-2xl bg-leaf py-3 text-sm font-bold text-leaf-foreground shadow-[0_3px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)] transition-transform active:scale-[0.98]"
                      >
                        {language === "es" ? "Leer artículo" : "Read article"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>

      {selectedArticle && (
        <main className="fixed inset-0 z-40 overflow-y-auto bg-background px-4 pb-10 pt-4 sm:px-8 sm:pt-8">
          <article
            className="mx-auto min-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-hidden rounded-[28px] bg-surface text-foreground shadow-xl ring-1 ring-border sm:min-h-[calc(100vh-4rem)]"
            aria-labelledby="blog-article-title"
          >
            <div className="flex items-center gap-3 bg-white/90 p-4 backdrop-blur-sm sm:p-6">
              <button
                type="button"
                aria-label={language === "es" ? "Volver al blog" : "Back to blog"}
                onClick={closeArticleDetail}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <ArrowLeft className="size-4" />
              </button>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                  {language === "es" ? "Blog local" : "Local blog"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{selectedArticle.readTime}</p>
              </div>
              <button
                type="button"
                onClick={goHome}
                aria-label={language === "es" ? "Ir a Inicio" : "Go to Home"}
                className="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <Home className="size-4" />
              </button>
            </div>
            <img
              src={selectedArticle.image}
              alt={selectedArticle.title}
              className="h-56 w-full object-cover sm:h-72"
            />
            <div className="p-5 sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                {selectedArticle.category}
              </p>
              <h1 id="blog-article-title" className="mt-2 font-display text-3xl leading-tight">
                {selectedArticle.title}
              </h1>
              <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                {selectedArticle.excerpt}
              </p>
              <div className="mt-6 space-y-4 text-sm leading-relaxed text-foreground/85">
                {selectedArticle.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
              <div className="mt-7 rounded-[22px] bg-background p-4 ring-1 ring-border">
                <p className="text-sm font-bold">
                  {selectedArticle.slug === "traslados-seguros-costa-rica" ||
                  selectedArticle.slug === "safe-transfers-costa-rica"
                    ? language === "es"
                      ? "¿Listo para viajar con tranquilidad?"
                      : "Ready to travel with peace of mind?"
                    : selectedArticle.slug === "mejores-lugares-cerca-de-la-fortuna" ||
                        selectedArticle.slug === "best-places-near-la-fortuna"
                      ? language === "es"
                        ? "¿Listo para explorar La Fortuna?"
                        : "Ready to explore La Fortuna?"
                      : language === "es"
                        ? "¿Listo para conocer Arenal?"
                        : "Ready to discover Arenal?"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {language === "es"
                    ? "Prepara tu ruta con TuraVía y coordina un traslado privado o compartido."
                    : "Plan your route with TuraVía and coordinate a private or shared transfer."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    closeArticleDetail();
                    window.setTimeout(openBookingPage, 280);
                  }}
                  className="mt-3 w-full rounded-2xl bg-leaf py-3 text-sm font-bold text-leaf-foreground transition-transform active:scale-[0.98]"
                >
                  {language === "es" ? "Planificar traslado" : "Plan a transfer"}
                </button>
              </div>
            </div>
          </article>
        </main>
      )}

      {selectedTour && (
        <main className="fixed inset-0 z-40 overflow-y-auto bg-background px-4 pb-28 pt-4 sm:px-8 sm:pb-10 sm:pt-8">
          <section
            className="tour-detail-shell mx-auto min-h-[calc(100vh-2rem)] w-full max-w-2xl rounded-[28px] bg-surface p-4 text-foreground shadow-xl ring-1 ring-border sm:min-h-[calc(100vh-4rem)] sm:p-7"
            aria-labelledby="tour-detail-title"
          >
            <div className="tour-detail-topbar flex items-center justify-between gap-3">
              <button
                type="button"
                aria-label={language === "es" ? "Volver a la lista" : "Back to list"}
                onClick={closeTourDetail}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <ArrowLeft className="size-4" />
              </button>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={goHome}
                  aria-label={language === "es" ? "Ir a Inicio" : "Go to Home"}
                  className="grid size-10 place-items-center rounded-full bg-white text-foreground shadow-md ring-1 ring-border"
                >
                  <Home className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={language === "es" ? "Guardar tour" : "Save tour"}
                  onClick={() =>
                    setFavoriteTours((current) =>
                      current.includes(selectedTour.title)
                        ? current.filter((title) => title !== selectedTour.title)
                        : [...current, selectedTour.title],
                    )
                  }
                  className="grid size-10 place-items-center rounded-full bg-white text-foreground shadow-md ring-1 ring-border"
                >
                  <Heart
                    className={`size-5 ${favoriteTours.includes(selectedTour.title) ? "fill-leaf text-leaf" : ""}`}
                  />
                </button>
              </div>
            </div>
            <div className="tour-detail-hero mt-3">
              <img src={selectedTour.image} alt={selectedTour.title} />
            </div>
            <h2 id="tour-detail-title" className="mt-5 font-display text-3xl leading-tight">
              {selectedTour.title}
            </h2>
            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="font-bold uppercase tracking-[0.12em] text-leaf-ink">
                {selectedTour.category}
              </span>
              <span>
                {selectedTour.meta} · ★ {selectedTour.rating}
              </span>
            </div>
            <p className="mt-3 text-lg font-bold text-leaf-ink">{selectedTour.price}</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {selectedTour.summary}
            </p>
            <div
              className="tour-route-map mt-5"
              aria-label={
                language === "es"
                  ? "Ruta de La Fortuna al tour"
                  : "Route from La Fortuna to the tour"
              }
            >
              <div className="tour-route-line" />
              <span className="tour-route-pin tour-route-pin-start">
                <MapPin className="size-4" />
              </span>
              <span className="tour-route-pin tour-route-pin-end">
                <MapPin className="size-4" />
              </span>
              <div className="tour-route-labels">
                <span>{language === "es" ? "Centro de La Fortuna" : "La Fortuna center"}</span>
                <span>{selectedTour.title}</span>
              </div>
            </div>
            <div className="tour-includes mt-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-leaf-ink">
                {language === "es" ? "Qué incluye" : "What's included"}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-semibold text-foreground">
                {[
                  { Icon: Compass, label: language === "es" ? "Guía" : "Guide" },
                  { Icon: CarFront, label: language === "es" ? "Transporte" : "Transport" },
                  { Icon: CheckCircle2, label: language === "es" ? "Entrada" : "Entrance" },
                  { Icon: Radio, label: language === "es" ? "Agua" : "Water" },
                ].map(({ Icon: IncludeIcon, label }) => (
                  <span key={label} className="flex items-center gap-2">
                    <IncludeIcon className="size-4 text-leaf" />
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection("tour-checkout")}
              className="mt-4 w-full rounded-2xl bg-leaf py-3.5 text-sm font-bold text-leaf-foreground shadow-[0_3px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)]"
            >
              {language === "es" ? "Reservar ahora" : "Book now"}
            </button>
            <section className="mt-5 rounded-[22px] bg-background p-4 ring-1 ring-border">
              <h3 className="text-sm font-bold">
                {language === "es" ? "Notas para tu viaje" : "Travel notes"}
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
                <li className="flex gap-2">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-leaf" />
                  <span>
                    <strong className="text-foreground">
                      {language === "es" ? "Qué llevar:" : "What to bring:"}
                    </strong>{" "}
                    {language === "es"
                      ? "Zapatos cómodos, agua y protección solar."
                      : "Comfortable shoes, water, and sun protection."}
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-leaf" />
                  <span>
                    <strong className="text-foreground">
                      {language === "es" ? "Punto de encuentro:" : "Meeting point:"}
                    </strong>{" "}
                    {language === "es"
                      ? "Se confirma con el operador al reservar."
                      : "Confirmed with the operator after booking."}
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-leaf" />
                  <span>
                    <strong className="text-foreground">
                      {language === "es" ? "Duración:" : "Duration:"}
                    </strong>{" "}
                    {selectedTour.meta}
                  </span>
                </li>
              </ul>
            </section>
            {finalReserveBanner}
            <section className="mt-5 rounded-[22px] bg-background p-4 ring-1 ring-border">
              <h3 className="text-sm font-bold">
                {language === "es" ? "Experiencias Locales" : "Local Experiences"}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {language === "es"
                  ? "Explora otras actividades de la zona."
                  : "Explore more activities in the area."}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(
                  [
                    [
                      "activities",
                      language === "es" ? "Actividades en La Fortuna" : "Activities in La Fortuna",
                    ],
                    ["rivers", language === "es" ? "Ríos y Aventuras" : "Rivers and Adventures"],
                    [
                      "parks",
                      language === "es"
                        ? "Parques y Puentes Colgantes"
                        : "Parks and Hanging Bridges",
                    ],
                    ["beaches", language === "es" ? "Playas" : "Beaches"],
                  ] as const
                ).map(([category, title]) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => openTourCategory(category)}
                    className="rounded-xl bg-surface px-2.5 py-2.5 text-left text-[11px] font-bold text-leaf-ink ring-1 ring-border"
                  >
                    {title}
                  </button>
                ))}
              </div>
            </section>
            <section className="mt-5 rounded-[22px] bg-background p-4 ring-1 ring-border">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold">
                  {language === "es" ? "Reseñas recientes" : "Recent reviews"}
                </h3>
                <span className="flex items-center gap-1 text-xs font-bold text-leaf-ink">
                  <Star className="size-3.5 fill-current" /> 4,9
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {language === "es"
                  ? "“La reserva fue sencilla y la experiencia se sintió cercana desde el primer mensaje.”"
                  : "“Booking was simple, and the experience felt personal from the first message.”"}
              </p>
              <p className="mt-2 text-[11px] font-bold text-leaf-ink">
                {language === "es"
                  ? "Familia viajera · Tour y traslado"
                  : "Traveling family · Tour and transfer"}
              </p>
            </section>
            <div id="tour-checkout" className="scroll-mt-4">
              <div className="mt-5 rounded-[22px] bg-background p-3 ring-1 ring-border">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {language === "es" ? "Método de pago" : "Payment method"}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {(["cash", "card"] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setTourPaymentMethod(method)}
                      className={`rounded-xl px-2 py-2.5 text-[11px] font-bold transition-colors ${tourPaymentMethod === method ? "bg-[#169bc5] text-white" : "bg-[#eef1f5] text-[#697180]"}`}
                    >
                      {method === "cash"
                        ? language === "es"
                          ? "Efectivo"
                          : "Cash"
                        : language === "es"
                          ? "Tarjeta"
                          : "Card"}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-leaf" />
                  <span>
                    {tourPaymentMethod === "cash"
                      ? language === "es"
                        ? "Solicita el tour y coordina el pago en efectivo con el operador."
                        : "Request the tour and coordinate cash payment with the operator."
                      : language === "es"
                        ? "Continúa a Stripe Checkout para pagar de forma segura; nunca ingreses los datos aquí."
                        : "Continue to Stripe Checkout for secure payment; never enter card details here."}
                  </span>
                </div>
                {tourPaymentMethod === "cash" && (
                  <button
                    type="button"
                    onClick={() => setTourWhatsAppSelected((selected) => !selected)}
                    className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-colors ${tourWhatsAppSelected ? "bg-[#25D366] text-white" : "bg-[#eef1f5] text-[#697180]"}`}
                  >
                    <MessageCircle className="size-4" />
                    {tourWhatsAppSelected
                      ? language === "es"
                        ? "WhatsApp seleccionado"
                        : "WhatsApp selected"
                      : language === "es"
                        ? "Seleccionar WhatsApp para enviar la reserva"
                        : "Select WhatsApp to send the booking"}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setTourPaymentMethod("card");
                  void confirmTourBooking(selectedTour, "card");
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#169bc5] py-3 text-xs font-bold text-white shadow-[0_3px_0_rgba(21,86,106,0.2)]"
              >
                <Radio className="size-4" />
                <Smartphone className="size-4" />
                {language === "es"
                  ? "Pagar con NFC · Acerca tu teléfono"
                  : "Pay with NFC · Tap your phone"}
              </button>
              <div className="mt-2 flex items-center justify-center gap-2 text-[10px] font-semibold text-muted-foreground">
                <CreditCard className="size-3.5" /> Apple Pay · Google Pay · Stripe
              </div>

              <div className="mt-5 rounded-[22px] bg-[#eef8fb] p-4 ring-1 ring-[#b8dce6]">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#15566a]">
                    {language === "es" ? "Resumen del pedido" : "Order summary"}
                  </h3>
                  <CheckCircle2 className="size-4 text-[#169bc5]" />
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-muted-foreground">
                      {language === "es" ? "Tour seleccionado" : "Selected tour"}
                    </span>
                    <span className="max-w-[58%] text-right font-semibold">
                      {selectedTour.title}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {language === "es" ? "Duración" : "Duration"}
                    </span>
                    <span className="font-semibold">{selectedTour.meta}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {language === "es" ? "Precio del tour" : "Tour price"}
                    </span>
                    <span className="font-semibold">{selectedTour.price}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {language === "es" ? "Cantidad" : "Quantity"}
                    </span>
                    <span className="font-semibold">1</span>
                  </div>
                  <div className="border-t border-[#b8dce6] pt-2">
                    <div className="flex items-center justify-between gap-4 text-sm font-bold text-[#15566a]">
                      <span>{language === "es" ? "Total estimado" : "Estimated total"}</span>
                      <span>{selectedTour.price}</span>
                    </div>
                  </div>
                  <p className="pt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {language === "es"
                      ? tourPaymentMethod === "card"
                        ? "Pago: Tarjeta · Checkout seguro de Stripe"
                        : "Pago: Efectivo · Envío: WhatsApp"
                      : tourPaymentMethod === "card"
                        ? "Payment: Card · Secure Stripe Checkout"
                        : "Payment: Cash · Send via: WhatsApp"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void confirmTourBooking(selectedTour)}
                disabled={
                  (tourPaymentMethod === "cash" && !tourWhatsAppSelected) ||
                  bookingStatus === "saving"
                }
                className="mt-4 w-full rounded-2xl bg-leaf py-3.5 text-sm font-bold text-leaf-foreground shadow-[0_3px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bookingStatus === "saving"
                  ? language === "es"
                    ? "Guardando…"
                    : "Saving…"
                  : language === "es"
                    ? tourPaymentMethod === "card"
                      ? "Pagar con Stripe Checkout"
                      : "Enviar reserva por WhatsApp"
                    : tourPaymentMethod === "card"
                      ? "Pay with Stripe Checkout"
                      : "Send booking by WhatsApp"}
              </button>
              {bookingStatus === "saved" && (
                <p className="mt-2 text-center text-xs font-semibold text-leaf-ink">
                  {language === "es"
                    ? "Solicitud de tour confirmada correctamente."
                    : "Tour request confirmed successfully."}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void confirmTourBooking(selectedTour, "card")}
              className="tour-fixed-payment fixed inset-x-4 bottom-[6.5rem] z-50 flex items-center justify-between gap-3 rounded-[24px] bg-white px-4 py-3 text-foreground shadow-[0_5px_0_color-mix(in_oklch,var(--color-jungle)_18%,transparent),0_12px_24px_rgba(0,0,0,0.16)] ring-1 ring-border sm:bottom-4 sm:hidden"
            >
              <span className="text-left">
                <span className="block text-[10px] font-semibold text-muted-foreground">
                  {language === "es" ? "Total" : "Total"}
                </span>
                <span className="block text-xl font-bold leading-none">{selectedTour.price}</span>
              </span>
              <span className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-leaf px-3 text-xs font-bold text-leaf-foreground">
                <Radio className="size-4" />
                {language === "es"
                  ? "Pagar con NFC - Acerca tu teléfono"
                  : "Pay with NFC - Tap your phone"}
              </span>
            </button>
          </section>
        </main>
      )}

      {tourConfirmation && (
        <main className="confirmation-screen fixed inset-0 z-[65] overflow-y-auto bg-background px-4 pb-10 pt-4 sm:px-8 sm:pt-8">
          <section className="confirmation-card mx-auto w-full max-w-md rounded-[30px] bg-white p-6 text-foreground shadow-2xl ring-1 ring-border sm:p-8">
            <div className="text-center">
              <CheckCircle2 className="mx-auto size-20 text-leaf" aria-hidden="true" />
              <h1 className="mt-4 font-display text-3xl font-bold">
                {language === "es" ? "¡Reserva lista!" : "Booking ready!"}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {tourConfirmation.persisted
                  ? language === "es"
                    ? "Tu solicitud fue guardada y enviada para coordinación."
                    : "Your request was saved and sent for coordination."
                  : language === "es"
                    ? "La solicitud fue preparada para WhatsApp. La persistencia se confirmará cuando el backend responda."
                    : "The request was prepared for WhatsApp. Persistence will be confirmed when the backend responds."}
              </p>
            </div>
            <div className="mt-6 rounded-2xl bg-[#E6F4EB] p-4 ring-1 ring-[#b9dfc8]">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-leaf-ink">
                {language === "es" ? "Detalles de la reserva" : "Booking details"}
              </p>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Tour</span>
                  <strong className="text-right">{tourConfirmation.title}</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    {language === "es" ? "Total" : "Total"}
                  </span>
                  <strong>{tourConfirmation.price}</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    {language === "es" ? "Método" : "Method"}
                  </span>
                  <strong>
                    {tourConfirmation.method === "cash"
                      ? language === "es"
                        ? "WhatsApp / efectivo"
                        : "WhatsApp / cash"
                      : "Stripe Checkout"}
                  </strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Código</span>
                  <strong>{tourConfirmation.id.slice(0, 8).toUpperCase()}</strong>
                </div>
              </div>
            </div>
            <div
              className="mx-auto mt-6 grid size-36 place-items-center rounded-2xl bg-white ring-8 ring-[#E6F4EB] shadow-sm"
              aria-label="QR de reserva"
            >
              <div className="grid size-24 grid-cols-5 gap-1 p-2 ring-2 ring-jungle">
                {Array.from({ length: 25 }, (_, index) => (
                  <span
                    key={index}
                    className={index % 3 === 0 || index % 7 === 0 ? "bg-jungle" : "bg-transparent"}
                  />
                ))}
              </div>
            </div>
            <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
              {tourConfirmation.persisted
                ? language === "es"
                  ? "Muestra este código al llegar para el check-in."
                  : "Show this code on arrival for check-in."
                : language === "es"
                  ? "Código local de referencia para tu solicitud de WhatsApp."
                  : "Local reference code for your WhatsApp request."}
            </p>
            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setTourConfirmation(null);
                  setActiveNav("routes");
                  openFeatureDetail("booking");
                }}
                className="w-full rounded-2xl bg-leaf py-3.5 text-sm font-bold text-white"
              >
                {language === "es" ? "Ver mis viajes" : "View my trips"}
              </button>
              <button
                type="button"
                onClick={() => setTourConfirmation(null)}
                className="w-full rounded-2xl border border-leaf bg-white py-3.5 text-sm font-bold text-leaf-ink"
              >
                {language === "es" ? "Volver a Inicio" : "Back to Home"}
              </button>
            </div>
          </section>
        </main>
      )}

      {paymentRequests.length > 0 && user && (
        <aside className="fixed inset-x-3 bottom-[13rem] z-30 mx-auto max-w-md rounded-[24px] bg-surface p-4 shadow-2xl ring-1 ring-[#169bc5]/35 sm:bottom-24">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#169bc5]/15 text-[#169bc5]">
              <Smartphone className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#15566a]">
                {language === "es"
                  ? "Cobro solicitado por tu conductor"
                  : "Payment requested by your driver"}
              </p>
              <p className="mt-1 text-sm font-bold">
                ₡{paymentRequests[0]!.amountCrc.toLocaleString("es-CR")}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {language === "es"
                  ? "Continúa a Stripe Checkout. Google Pay aparecerá si está disponible en tu dispositivo."
                  : "Continue to Stripe Checkout. Google Pay appears when available on your device."}
              </p>
              <button
                type="button"
                onClick={async () => {
                  const request = paymentRequests[0];
                  if (!request) return;
                  const idToken = await user.getIdToken();
                  const response = await fetch("/api/stripe/create-checkout-session", {
                    method: "POST",
                    headers: {
                      "content-type": "application/json",
                      authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify({
                      paymentRequestId: request.id,
                      bookingId: request.bookingId,
                      currency: "crc",
                      successUrl: `${window.location.origin}/?payment=request-success`,
                      cancelUrl: `${window.location.origin}/?payment=request-cancelled`,
                    }),
                  });
                  const checkout = (await response.json()) as {
                    checkoutUrl?: string;
                    error?: string;
                  };
                  if (checkout.checkoutUrl) window.location.assign(checkout.checkoutUrl);
                  else
                    setAuthError(
                      checkout.error ??
                        (language === "es"
                          ? "No se pudo iniciar el pago."
                          : "Payment could not be started."),
                    );
                }}
                className="mt-3 w-full rounded-xl bg-[#169bc5] py-2.5 text-xs font-bold text-white"
              >
                {language === "es"
                  ? "Pagar con Google Pay / Stripe"
                  : "Pay with Google Pay / Stripe"}
              </button>
            </div>
          </div>
        </aside>
      )}

      {paymentOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center"
          role="presentation"
          onClick={() => setPaymentOpen(false)}
        >
          <section
            className="w-full max-w-md rounded-[28px] bg-surface p-5 text-foreground shadow-2xl ring-1 ring-border"
            role="dialog"
            aria-modal="true"
            aria-labelledby="card-payment-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                  {language === "es" ? "Pago protegido" : "Protected payment"}
                </p>
                <h2 id="card-payment-title" className="mt-1 font-display text-2xl">
                  {language === "es" ? "Pagar con tarjeta" : "Pay by card"}
                </h2>
              </div>
              <button
                type="button"
                aria-label={language === "es" ? "Cerrar pago" : "Close payment"}
                onClick={() => setPaymentOpen(false)}
                className="grid size-9 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-5 rounded-2xl bg-background p-4 text-sm leading-relaxed ring-1 ring-border">
              {language === "es"
                ? "Serás dirigido a Stripe Checkout o Payment Element para completar el pago. TuraVía no almacena números de tarjeta ni códigos de seguridad."
                : "You will continue to Stripe Checkout or Payment Element to complete payment. TuraVía never stores card numbers or security codes."}
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <ShieldCheck className="size-4 text-leaf" />
              {language === "es" ? "Procesamiento seguro y cifrado" : "Secure encrypted processing"}
            </div>
            <button
              type="button"
              onClick={() => setPaymentOpen(false)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#169bc5] py-3.5 text-sm font-bold text-white"
            >
              <Radio className="size-4" />
              <Smartphone className="size-4" />
              {language === "es"
                ? "Pagar con NFC · Acerca tu teléfono"
                : "Pay with NFC · Tap your phone"}
            </button>
            <p className="mt-2 text-center text-[10px] font-semibold text-muted-foreground">
              Apple Pay · Google Pay · Stripe Checkout
            </p>
            <button
              type="button"
              disabled
              className="mt-3 w-full rounded-2xl bg-leaf py-3.5 text-sm font-bold text-leaf-foreground disabled:cursor-not-allowed disabled:opacity-55"
            >
              {language === "es"
                ? "Configurar Stripe para continuar"
                : "Configure Stripe to continue"}
            </button>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">
              {language === "es"
                ? "El pago real se habilita al conectar Stripe Checkout en el backend."
                : "Live payment is enabled after connecting Stripe Checkout in the backend."}
            </p>
          </section>
        </div>
      )}

      {profileOpen && (
        <div
          className="profile-overlay fixed inset-0 z-40 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-3"
          role="presentation"
          onClick={() => setProfileOpen(false)}
        >
          <section
            className="profile-screen w-full max-w-md rounded-t-[30px] bg-surface p-5 text-foreground shadow-2xl ring-1 ring-border sm:rounded-[28px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                  {language === "es" ? "Cuenta segura" : "Secure account"}
                </p>
                <h2 id="profile-title" className="mt-1 font-display text-2xl">
                  {language === "es" ? "Tu perfil" : "Your profile"}
                </h2>
              </div>
              <button
                type="button"
                aria-label={language === "es" ? "Cerrar perfil" : "Close profile"}
                onClick={() => setProfileOpen(false)}
                className="grid size-9 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="profile-summary mt-5 rounded-[24px] bg-background p-4 ring-1 ring-border">
              <div className="flex items-center gap-3">
                <div className="grid size-14 shrink-0 place-items-center rounded-full bg-leaf text-xl font-black text-leaf-foreground">
                  {user?.email?.slice(0, 2).toUpperCase() ?? "TV"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold">
                    {user?.displayName || user?.email || (language === "es" ? "Invitado" : "Guest")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {language === "es" ? "Explora, reserva y viaja" : "Explore, book and travel"}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 divide-x divide-border text-center">
                <div>
                  <strong className="block text-lg">0</strong>
                  <span className="text-[10px] text-muted-foreground">
                    {language === "es" ? "Viajes" : "Trips"}
                  </span>
                </div>
                <div>
                  <strong className="block text-lg">—</strong>
                  <span className="text-[10px] text-muted-foreground">
                    {language === "es" ? "Rating" : "Rating"}
                  </span>
                </div>
                <div>
                  <strong className="block text-lg">0</strong>
                  <span className="text-[10px] text-muted-foreground">
                    {language === "es" ? "Favoritos" : "Favorites"}
                  </span>
                </div>
              </div>
            </div>
            <div className="profile-links mt-4 space-y-2">
              <p className="px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                {language === "es" ? "Mi cuenta" : "My account"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  openFeatureDetail("booking");
                }}
                className="profile-link-row"
              >
                <CalendarDays className="size-5" />{" "}
                <span>{language === "es" ? "Mis reservas" : "My bookings"}</span>
                <ArrowRight className="ml-auto size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  if (selectedTour) scrollToSection("tour-checkout");
                  else openFeatureDetail("booking");
                }}
                className="profile-link-row"
              >
                <Radio className="size-5" />{" "}
                <span>{language === "es" ? "Pagos NFC" : "NFC payments"}</span>
                <ArrowRight className="ml-auto size-4" />
              </button>
              <button
                type="button"
                onClick={() => setLanguage(language === "es" ? "en" : "es")}
                className="profile-link-row"
              >
                <Compass className="size-5" />{" "}
                <span>{language === "es" ? "Idioma" : "Language"}</span>
                <strong className="ml-auto text-xs">{language.toUpperCase()}</strong>
              </button>
            </div>
            {!isFirebaseAuthConfigured() ? (
              <p className="mt-5 rounded-2xl bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-500/20">
                {language === "es"
                  ? "La cuenta estará disponible cuando se configuren las variables VITE_FIREBASE_* del despliegue."
                  : "Accounts become available after the deployment VITE_FIREBASE_* variables are configured."}
              </p>
            ) : user ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl bg-background p-4 ring-1 ring-border">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">
                    {language === "es" ? "Sesión activa" : "Signed in"}
                  </p>
                  <p className="mt-1 font-semibold">{user.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {language === "es"
                      ? "Cliente · tus reservas pueden asociarse a esta cuenta."
                      : "Client · your bookings can be associated with this account."}
                  </p>
                </div>
                {driverRoleAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActiveRole("driver");
                    }}
                    className="w-full rounded-2xl bg-primary py-3 font-bold text-primary-foreground"
                  >
                    {language === "es" ? "Cambiar a modo conductor" : "Switch to driver mode"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="w-full rounded-2xl bg-jungle py-3 font-bold text-white"
                >
                  {language === "es" ? "Cerrar sesión" : "Sign out"}
                </button>
              </div>
            ) : (
              <form
                className="mt-5 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (authMethod === "phone") {
                    void (phoneVerification ? verifyPhoneCode() : requestPhoneCode());
                  } else {
                    void submitAuth(event);
                  }
                }}
              >
                <p className="text-sm text-muted-foreground">
                  {language === "es"
                    ? "Crea una cuenta para identificar tus reservas. Los clientes no tienen acceso al panel del conductor."
                    : "Create an account to identify your bookings. Clients cannot access the driver panel."}
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-background p-1 ring-1 ring-border">
                  <button
                    type="button"
                    onClick={() => setAuthMethod("email")}
                    className={`rounded-xl py-2 text-xs font-bold ${authMethod === "email" ? "bg-leaf text-leaf-foreground" : "text-muted-foreground"}`}
                  >
                    {language === "es" ? "Correo" : "Email"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMethod("phone")}
                    className={`rounded-xl py-2 text-xs font-bold ${authMethod === "phone" ? "bg-leaf text-leaf-foreground" : "text-muted-foreground"}`}
                  >
                    {language === "es" ? "Teléfono" : "Phone"}
                  </button>
                </div>
                {authMethod === "phone" ? (
                  <>
                    <label className="block text-sm font-semibold">
                      {language === "es" ? "Número de teléfono" : "Phone number"}
                      <input
                        required
                        type="tel"
                        placeholder="+50688888888"
                        value={authPhone}
                        onChange={(event) => setAuthPhone(event.target.value)}
                        disabled={Boolean(phoneVerification)}
                        className="mt-1 w-full rounded-xl bg-background px-3 py-3 ring-1 ring-border outline-none focus:ring-2 focus:ring-leaf disabled:opacity-60"
                      />
                    </label>
                    {phoneVerification && (
                      <label className="block text-sm font-semibold">
                        {language === "es" ? "Código SMS" : "SMS code"}
                        <input
                          required
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          value={authCode}
                          onChange={(event) => setAuthCode(event.target.value)}
                          className="mt-1 w-full rounded-xl bg-background px-3 py-3 tracking-[0.35em] ring-1 ring-border outline-none focus:ring-2 focus:ring-leaf"
                        />
                      </label>
                    )}
                    <div id="turavia-phone-recaptcha" />
                  </>
                ) : (
                  <>
                    <label className="block text-sm font-semibold">
                      {language === "es" ? "Correo" : "Email"}
                      <input
                        required
                        type="email"
                        value={authEmail}
                        onChange={(event) => setAuthEmail(event.target.value)}
                        className="mt-1 w-full rounded-xl bg-background px-3 py-3 ring-1 ring-border outline-none focus:ring-2 focus:ring-leaf"
                      />
                    </label>
                    <label className="block text-sm font-semibold">
                      {language === "es" ? "Contraseña" : "Password"}
                      <input
                        required
                        minLength={6}
                        type="password"
                        value={authPassword}
                        onChange={(event) => setAuthPassword(event.target.value)}
                        className="mt-1 w-full rounded-xl bg-background px-3 py-3 ring-1 ring-border outline-none focus:ring-2 focus:ring-leaf"
                      />
                    </label>
                  </>
                )}
                {authError && (
                  <p
                    role="alert"
                    className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
                  >
                    {authError}
                  </p>
                )}
                <button
                  disabled={authSubmitting}
                  className="w-full rounded-2xl bg-leaf py-3 font-bold text-leaf-foreground disabled:opacity-60"
                >
                  {authSubmitting
                    ? language === "es"
                      ? "Procesando…"
                      : "Processing…"
                    : authMethod === "phone"
                      ? phoneVerification
                        ? language === "es"
                          ? "Verificar código"
                          : "Verify code"
                        : language === "es"
                          ? "Enviar código SMS"
                          : "Send SMS code"
                      : authMode === "login"
                        ? language === "es"
                          ? "Iniciar sesión"
                          : "Sign in"
                        : language === "es"
                          ? "Crear cuenta"
                          : "Create account"}
                </button>
                {authMethod === "email" && (
                  <button
                    type="button"
                    onClick={() => void signInGoogle()}
                    disabled={authSubmitting}
                    className="w-full rounded-2xl bg-background py-3 text-sm font-bold text-foreground ring-1 ring-border disabled:opacity-60"
                  >
                    {language === "es" ? "Continuar con Google" : "Continue with Google"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === "login" ? "register" : "login");
                    setAuthError("");
                  }}
                  className="w-full text-xs font-bold text-leaf-ink"
                >
                  {authMode === "login"
                    ? language === "es"
                      ? "¿No tienes cuenta? Regístrate"
                      : "No account? Register"
                    : language === "es"
                      ? "Ya tengo cuenta · Iniciar sesión"
                      : "I already have an account · Sign in"}
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {selectedFeature && featureContent && (
        <main
          className={`push-screen fixed inset-0 z-[55] overflow-y-auto bg-background px-4 pb-10 pt-4 text-foreground sm:px-8 sm:pt-8 ${featureTransition === "exit" ? "is-exiting" : ""}`}
        >
          <section
            className={`trips-screen ${selectedFeature === "booking" ? "feature-booking" : ""} mx-auto min-h-[calc(100vh-2rem)] w-full max-w-2xl rounded-[30px] bg-surface p-5 shadow-xl ring-1 ring-border sm:min-h-[calc(100vh-4rem)] sm:p-8`}
          >
            <header className="flex items-center gap-3 border-b border-border pb-5">
              <button
                type="button"
                onClick={closeFeatureDetail}
                aria-label={language === "es" ? "Volver" : "Go back"}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <ArrowLeft className="size-4" />
              </button>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                  {featureContent.eyebrow}
                </p>
                <h1 className="font-display text-2xl font-bold">{featureContent.title}</h1>
              </div>
              <button
                type="button"
                onClick={goHome}
                aria-label={language === "es" ? "Ir a Inicio" : "Go to Home"}
                className="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <Home className="size-4" />
              </button>
            </header>

            <div className="mt-8 grid place-items-center rounded-[26px] bg-gradient-to-br from-leaf/20 via-background to-primary/10 py-12 ring-1 ring-border">
              <span className="grid size-24 place-items-center rounded-full bg-leaf text-leaf-foreground shadow-[0_7px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)]">
                <FeatureIcon className="size-11" />
              </span>
            </div>

            <p className="mt-7 text-base leading-relaxed text-muted-foreground">
              {featureContent.description}
            </p>

            {selectedFeature === "booking" && (
              <section className="mt-6 rounded-[24px] bg-background p-4 ring-1 ring-border">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-leaf-ink">
                      {language === "es" ? "Tus solicitudes" : "Your requests"}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold">
                      {language === "es" ? "Reservaciones actuales" : "Current reservations"}
                    </h2>
                  </div>
                  <CalendarDays className="size-5 text-leaf" aria-hidden="true" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-background p-1 ring-1 ring-border">
                  {(
                    [
                      ["upcoming", language === "es" ? "Próximos" : "Upcoming"],
                      ["past", language === "es" ? "Pasados" : "Past"],
                      ["favorites", language === "es" ? "Favoritos" : "Favorites"],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setTripsTab(tab)}
                      className={`rounded-xl py-2 text-[11px] font-bold ${tripsTab === tab ? "bg-leaf text-white" : "text-muted-foreground"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {tripsTab === "upcoming" && currentReservations.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {currentReservations.map((reservation) => (
                      <article
                        key={reservation.id}
                        className="rounded-2xl bg-white p-3 text-sm ring-1 ring-border"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-bold">{reservation.title}</p>
                          <span className="rounded-full bg-leaf/15 px-2 py-1 text-[10px] font-bold text-leaf-ink">
                            {reservation.status === "scheduled"
                              ? language === "es"
                                ? "Programada"
                                : "Scheduled"
                              : language === "es"
                                ? "Solicitada"
                                : "Requested"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{reservation.details}</p>
                        <p className="mt-2 text-[10px] text-muted-foreground">
                          ID: {reservation.id}
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 rounded-2xl border border-dashed border-border px-4 py-5 text-sm leading-relaxed text-muted-foreground">
                    {language === "es"
                      ? "Todavía no tienes reservaciones en esta sesión. Puedes agendar un tour al final."
                      : "You do not have reservations in this session yet. You can schedule a tour below."}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setTourPickerOpen(true)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-jungle py-3.5 text-sm font-bold text-primary-foreground shadow-[0_4px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)] transition-transform active:scale-[0.98]"
                >
                  <CalendarDays className="size-4" />
                  {language === "es" ? "Agendar un tour" : "Schedule a tour"}
                </button>
              </section>
            )}

            {selectedFeature === "promotion" && (
              <div className="mt-6 rounded-2xl bg-[#ff9f1c] p-5 text-[#22170a] shadow-lg">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em]">
                  {language === "es" ? "Promoción local" : "Local promotion"}
                </p>
                <p className="mt-1 font-display text-3xl font-bold">Pizza La Fortuna</p>
                <p className="mt-2 font-bold">
                  {language === "es" ? "2x1 · desde ₡9.990" : "2-for-1 · from ₡9,990"}
                </p>
              </div>
            )}

            {selectedFeature !== "booking" && (
              <button
                type="button"
                onClick={() => continueFromFeature(selectedFeature)}
                className="mt-8 w-full rounded-2xl bg-jungle py-4 text-sm font-bold text-primary-foreground shadow-[0_4px_0_color-mix(in_oklch,var(--color-jungle)_35%,transparent)] transition-transform active:scale-[0.98]"
              >
                {featureContent.action}
              </button>
            )}
          </section>
        </main>
      )}

      {tourPickerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          role="presentation"
          onClick={() => setTourPickerOpen(false)}
        >
          <section
            className="w-full max-w-2xl rounded-[30px] bg-surface p-5 text-foreground shadow-2xl ring-1 ring-border sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-picker-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-3 border-b border-border pb-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                  {language === "es" ? "Tipo de actividad" : "Activity type"}
                </p>
                <h2 id="tour-picker-title" className="mt-1 font-display text-2xl font-bold">
                  {language === "es"
                    ? "¿Qué tour quieres agendar?"
                    : "Which tour would you like to schedule?"}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {language === "es"
                    ? "Selecciona una categoría para abrir sus detalles y reservar."
                    : "Select a category to open its details and book."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTourPickerOpen(false)}
                aria-label={language === "es" ? "Cerrar selector de tour" : "Close tour selector"}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <X className="size-4" />
              </button>
            </header>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {(
                [
                  [
                    "activities",
                    language === "es" ? "Actividades en La Fortuna" : "Activities in La Fortuna",
                    "category-arenal.jpg",
                  ],
                  [
                    "rivers",
                    language === "es" ? "Ríos y Aventuras" : "Rivers and Adventures",
                    riverImage,
                  ],
                  [
                    "parks",
                    language === "es" ? "Parques y Puentes Colgantes" : "Parks and Hanging Bridges",
                    misticoImage,
                  ],
                  ["beaches", language === "es" ? "Playas" : "Beaches", "category-playas.jpg"],
                ] as const
              ).map(([category, title, image]) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => openTourCategory(category)}
                  className="overflow-hidden rounded-[22px] bg-white text-left shadow-lg ring-1 ring-border transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <img
                    src={
                      image.startsWith("/") || image.includes("/")
                        ? image
                        : `${import.meta.env.BASE_URL}${image}`
                    }
                    alt={title}
                    className="h-28 w-full object-cover"
                  />
                  <span className="flex items-center justify-between gap-2 p-3 text-sm font-bold">
                    {title}
                    <ArrowRight className="size-4 shrink-0 text-leaf-ink" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {destinationSearchOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          role="presentation"
          onClick={closeDestinationSearch}
        >
          <section
            className="w-full max-w-2xl rounded-[30px] bg-surface p-5 text-foreground shadow-2xl ring-1 ring-border sm:max-h-[min(720px,calc(100vh-3rem))] sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="destination-search-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-3 border-b border-border pb-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-leaf-ink">
                  {language === "es" ? "Destino" : "Destination"}
                </p>
                <h1 id="destination-search-title" className="mt-1 font-display text-2xl font-bold">
                  {language === "es" ? "¿A dónde vas?" : "Where are you going?"}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setDestinationSearchOpen(false)}
                aria-label={language === "es" ? "Cerrar búsqueda" : "Close search"}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-transform active:scale-95"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="mt-7 flex items-center gap-3 rounded-2xl bg-background px-4 py-3 ring-1 ring-border focus-within:ring-2 focus-within:ring-primary">
              <Search className="size-5 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={destinationQuery}
                onChange={(event) => setDestinationQuery(event.target.value)}
                placeholder={
                  language === "es" ? "Ingresa una dirección o lugar" : "Enter an address or place"
                }
                aria-label={language === "es" ? "Buscar destino" : "Search destination"}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>

            <div className="mt-6 space-y-2" aria-live="polite">
              <p className="px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                {language === "es" ? "Sugerencias" : "Suggestions"}
              </p>
              {destinationSuggestions.length > 0 ? (
                destinationSuggestions.map((place) => (
                  <button
                    key={place}
                    type="button"
                    onClick={() => selectDestination(place)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-background px-4 py-4 text-left ring-1 ring-border transition-colors hover:bg-muted active:scale-[0.99]"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                      <MapPin className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{place}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                ))
              ) : (
                <p className="rounded-2xl bg-background px-4 py-5 text-sm text-muted-foreground ring-1 ring-border">
                  {language === "es"
                    ? "No encontramos una sugerencia. Puedes continuar con la dirección escrita."
                    : "No suggestion found. You can continue with the address you entered."}
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      <nav
        className="pointer-events-none fixed bottom-0 left-1/2 z-20 w-full max-w-[400px] -translate-x-1/2 px-8 pb-4 lg:max-w-lg"
        aria-label={language === "es" ? "Navegación principal" : "Main navigation"}
      >
        <div className="bottom-nav-shell pointer-events-auto flex scale-[0.94] items-center justify-between rounded-[26px] bg-jungle/95 px-6 py-2.5 text-primary-foreground shadow-2xl ring-1 ring-primary-foreground/10 backdrop-blur-md">
          {[
            {
              id: "home" as const,
              label: t.home,
              icon: Home,
              action: () => {
                goHome();
              },
            },
            {
              id: "routes" as const,
              label: t.routes,
              icon: RouteIcon,
              action: () => {
                setActiveNav("routes");
                openFeatureDetail("booking");
              },
            },
            {
              id: "profile" as const,
              label: t.profile,
              icon: UserRound,
              action: () => {
                setActiveNav("profile");
                setProfileOpen(true);
              },
            },
          ].map(({ id, label, icon: Icon, action }) => (
            <button
              key={label}
              onClick={action}
              aria-current={activeNav === id ? "page" : undefined}
              className={`bottom-nav-item flex min-w-12 flex-col items-center gap-1 text-[10px] font-bold ${activeNav === id ? "is-active text-primary-foreground" : "text-panel-muted-foreground"}`}
            >
              <span className="bottom-nav-icon grid size-8 place-items-center rounded-xl">
                <Icon className="size-4" />
              </span>
              <span className="bottom-nav-label">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}
