export interface RequestBaseM {
  officeId: string;
  traceId?: string;
}

export interface AmadeusResSession {
  "@TransactionStatusCode": any;
  SessionId: string;
  SequenceNumber: string;
  SecurityToken: string;
}

export interface AmadeusReqSession {
  SessionId: string;
  SequenceNumber: string;
  SecurityToken: string;
  isStateFull: boolean;
  InSeries: boolean;
  End: boolean;
}

export type TripType = "OW" | "RT" | "MC";
export type PaxType = "ADT" | "CHD" | "INF";

export interface FlightSegment {
  departureCity: string;
  arrivalCity: string;
  companyCode: string;
  flightNumber: string;
  RBDCode: string;
  departureDateTime: string;
  arrivalDateTime?: string;
  fareBasis?: string;
}

export interface PassportInfo {
  identityDocID: string;
  issuingCountryCode: string;
  citizenshipCountryCode: string;
  genderCode: "M" | "F";
  expiryDate: string;
  birthdate: string;
}

export interface Passenger {
  paxType: PaxType;
  titleName?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  DOB?: string;
  frequentFlyerAirline?: string;
  frequentFlyerNumber?: string;
  infantPaxRef?: string;
  passport?: PassportInfo;
  withADT: number;
}

export interface ContactInfo {
  email: string;
  mobileNumber: string;
}

export type BookingStepName =
  | "AirSellFromRecommendationV2"
  | "PNRAddMultiElementsPassengerV2"
  | "FarePricePNRWithBookingClassV2"
  | "TicketCreateTSTFromPricing"
  | "PNRAddMultiElementsSavePNR";

export interface BookingChainErrorParams {
  step: BookingStepName;
  endpoint: string;
  message: string;
  httpStatus?: number;
  apiStatusCode?: string;
  apiErrorCode?: string;
  raw?: unknown;
}

export class BookingChainError extends Error {
  readonly step: BookingStepName;
  readonly endpoint: string;
  readonly httpStatus?: number;
  readonly apiStatusCode?: string;
  readonly apiErrorCode?: string;
  readonly raw?: unknown;

  constructor(params: BookingChainErrorParams) {
    super(`[${params.step}] ${params.message}`);
    this.name = "BookingChainError";
    this.step = params.step;
    this.endpoint = params.endpoint;
    this.httpStatus = params.httpStatus;
    this.apiStatusCode = params.apiStatusCode;
    this.apiErrorCode = params.apiErrorCode;
    this.raw = params.raw;
  }
}

/** Error envelope returned by the Amadeus WS wrapper on upstream failures. */
export interface ApiErrorEnvelope {
  Error: {
    ErrorCode: string;
    ErrorMessage: string;
  };
}

export interface AirSellFromRecommendationV2Request {
  // requestBase: RequestBaseM;
  noOfAdults: number;
  noOfChildren: number;
  noOfInfants: number;
  tripType: TripType;
  departureFlights: FlightSegment[];
  returnFlights?: FlightSegment[];
  multiFlights?: FlightSegment[];
  session: AmadeusReqSession;
  [key: string]: unknown;
}

export interface AirSellFromRecommendationV2Response {
  Air_SellFromRecommendationReply: {
    statusCode: string;
    Session: AmadeusResSession;
    soldSegments?: Array<{ lineNumber: number } & Record<string, unknown>>;
    raw?: unknown;
    [key: string]: unknown;
  };
}

export interface PNRAddMultiElementsPassengerV2Request {
  session: AmadeusReqSession;
  passengerList: Passenger[];
  bookingOID: string;
  ticketIndicator: "TL";
  ticketTimeLimitDate: string | Date;
  remarks?: string[];
  remarkType?: "RM";
  [key: string]: unknown;
}

export interface PNRAddMultiElementsPassengerV2Response {
  PNR_Reply: {
    statusCode: string;
    Session: AmadeusResSession;
    [key: string]: unknown;
  };
}

export interface TicketCreateTSTFromPricingRequest {
  requestBase: RequestBaseM;
  Session: AmadeusReqSession;
  [key: string]: unknown;
}

export interface TicketCreateTSTFromPricingResponse {
  statusCode: string;
  session: AmadeusResSession;
  tstNumbers: string[];
  [key: string]: unknown;
}

export interface PNRAddMultiElementsSavePNRRequest {
  remarkType?: string;
  ticketTimeLimitDate?: string;
  session: AmadeusReqSession;
  optionCode: "11";
  bookingOID: string;
  rfLongFreeText: string;
  remarkList?: Array<{
    remarkType: string;
    remarkCategory: string;
    remarkText: string;
    paxRefType: string;
    paxRefNumber: string;
  }>;
  contactList: ContactInfo[];

  [key: string]: unknown;
}

export interface PNRAddMultiElementsSavePNRResponse {
  statusCode: string;
  pnrHeader: {
    reservationInfo: {
      reservation: {
        controlNumber: string;
        [key: string]: unknown;
      };
    };
  };
  [key: string]: unknown;
}
