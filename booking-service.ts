import { AmadeusReqSession } from "./booking-types";
/**
 * Booking chain orchestrator (ตายตัว ใน session เดียว):
 *   AirSellFromRecommendationV2 → PNRAddMultiElementsPassengerV2
 *   → FarePricePNRWithBookingClassV2 → TicketCreateTSTFromPricing
 *   → PNRAddMultiElementsSavePNR (optionCode="11", End=true) → record locator
 *
 * Types live in booking-types.ts, raw HTTP calls in booking-api.ts.
 */

import {
  addPassengers,
  airSellFromRecommendation,
  createTst,
  endpointFor,
  savePnr,
} from "./booking-api";
import {
  AirSellFromRecommendationV2Response,
  BookingChainError,
  ContactInfo,
  FlightSegment,
  Passenger,
  PNRAddMultiElementsPassengerV2Response,
  PNRAddMultiElementsSavePNRResponse,
  RequestBaseM,
  TicketCreateTSTFromPricingResponse,
  TripType,
} from "./booking-types";

export * from "./booking-types";

export interface CreateBookingInput {
  requestBase: RequestBaseM;
  tripType: TripType;
  adults: number;
  children?: number;
  infants?: number;
  departureFlights: FlightSegment[];
  returnFlights?: FlightSegment[];
  multiFlights?: FlightSegment[];
  passengers: Passenger[];
  currencyCode?: string;
  ticketTimeLimitDate: string;
  remarks?: string[];
  contactList: ContactInfo[];
  departFlightSegmentCount: number;
  returnFlightSegmentCount: number;
}

export interface CreateBookingResult {
  recordLocator: string;
  steps: {
    airSell: AirSellFromRecommendationV2Response;
    passenger: PNRAddMultiElementsPassengerV2Response;
    // ticketTst: TicketCreateTSTFromPricingResponse;
    savePnr: PNRAddMultiElementsSavePNRResponse;
  };
}

export async function createBooking(
  input: CreateBookingInput,
): Promise<CreateBookingResult> {
  const bookingOID = input.requestBase.officeId;

  const session: AmadeusReqSession = {
    isStateFull: true,
    InSeries: false,
    End: false,
    SessionId: "",
    SequenceNumber: "",
    SecurityToken: "",
  };

  const airSell = await airSellFromRecommendation({
    noOfAdults: input.adults,
    noOfChildren: input.children || 0,
    noOfInfants: input.infants || 0,
    tripType: input.tripType,
    adults: input.adults,
    children: input.children,
    infants: input.infants,
    departureFlights: input.departureFlights,
    returnFlights: input.returnFlights,
    multiFlights: input.multiFlights,
    session,
    useBookingOfficeID: true,
    bookingOID,
  });

  session.SessionId = airSell.Air_SellFromRecommendationReply.Session.SessionId;
  session.SequenceNumber = "2";
  session.SecurityToken =
    airSell.Air_SellFromRecommendationReply.Session.SecurityToken ?? "UNKNOWN";
  session.InSeries = true;

  const passenger = await addPassengers({
    session,
    passengerList: input.passengers,
    bookingOID,
    ticketIndicator: "TL",
    ticketTimeLimitDate: input.ticketTimeLimitDate,
    remarks: input.remarks,
    remarkType: "RM",
  });

  session.SessionId = passenger.PNR_Reply.Session.SessionId;
  session.SequenceNumber = "3";
  session.SecurityToken =
    passenger.PNR_Reply.Session.SecurityToken ?? "UNKNOWN";
  session.InSeries = false;
  session.End = true;

  //INFO: phase 2 เช็คราคา FareInformativePricingWithoutPNR & ticketTst

  // const ticketTst = await createTst({
  //   requestBase: input.requestBase,
  //   session: pricing.session,
  // });

  const savePnrResult = await savePnr({
    remarkType: "RM",
    ticketTimeLimitDate: input.ticketTimeLimitDate,
    departFlightSegmentCount: input.departFlightSegmentCount,
    returnFlightSegmentCount: input.returnFlightSegmentCount,
    session,
    optionCode: "11",
    bookingOID,
    rfLongFreeText: "AI copilot",
    remarkList: [],
    contactList: input.contactList,
  });

  const recordLocator =
    savePnrResult.pnrHeader?.reservationInfo?.reservation?.controlNumber;
  if (!recordLocator) {
    throw new BookingChainError({
      step: "PNRAddMultiElementsSavePNR",
      endpoint: endpointFor("PNRAddMultiElementsSavePNR"),
      message:
        "SavePNR succeeded but no controlNumber (record locator) was returned",
      apiStatusCode: savePnrResult.statusCode,
      raw: savePnrResult,
    });
  }

  return {
    recordLocator,
    steps: {
      airSell,
      passenger,
      //   pricing,
      //   ticketTst,
      savePnr: savePnrResult,
    },
  };
}
