/**
 * Raw HTTP calls for each step of the booking chain, plus shared status-code
 * handling. See booking-service.ts for the orchestrator that sequences these.
 */

import axios, { AxiosError } from "axios";
import {
  AirSellFromRecommendationV2Request,
  AirSellFromRecommendationV2Response,
  ApiErrorEnvelope,
  BookingChainError,
  BookingStepName,
  PNRAddMultiElementsPassengerV2Request,
  PNRAddMultiElementsPassengerV2Response,
  PNRAddMultiElementsSavePNRRequest,
  PNRAddMultiElementsSavePNRResponse,
  TicketCreateTSTFromPricingRequest,
  TicketCreateTSTFromPricingResponse,
} from "./booking-types";

const BASE_URL = "https://cod-flight-api-uat.azurewebsites.net/API";

const ENDPOINTS: Record<BookingStepName, string> = {
  AirSellFromRecommendationV2: `${BASE_URL}/AirSellFromRecommendationV2.aspx`,
  PNRAddMultiElementsPassengerV2: `${BASE_URL}/PNRAddMultiElementsPassengerV2.aspx`,
  FarePricePNRWithBookingClassV2: `${BASE_URL}/FarePricePNRWithBookingClassV2.aspx`,
  TicketCreateTSTFromPricing: `${BASE_URL}/TicketCreateTSTFromPricing.aspx`,
  PNRAddMultiElementsSavePNR: `${BASE_URL}/PNRAddMultiElementsSavePNR.aspx`,
};

export function endpointFor(step: BookingStepName): string {
  return ENDPOINTS[step];
}

async function callBookingApi<TReq, TRes>(
  step: BookingStepName,
  body: TReq,
): Promise<TRes> {
  const endpoint = ENDPOINTS[step];

  let json: unknown;
  let httpStatus: number;

  try {
    const response = await axios.post(endpoint, body, {
      headers: { "Content-Type": "application/json" },
      validateStatus: () => true,
      transformResponse: (data: string) => data,
    });

    httpStatus = response.status;

    const text = response.data as string;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      throw new BookingChainError({
        step,
        endpoint,
        message: "Response body was not valid JSON",
        httpStatus,
        raw: text,
      });
    }

    if (httpStatus < 200 || httpStatus >= 300) {
      throw new BookingChainError({
        step,
        endpoint,
        message: `HTTP ${httpStatus} ${response.statusText}`,
        httpStatus,
        raw: json,
      });
    }
  } catch (err) {
    if (err instanceof BookingChainError) {
      throw err;
    }
    const axiosErr = err as AxiosError;
    throw new BookingChainError({
      step,
      endpoint,
      message: `Network error: ${axiosErr.message}`,
      raw: axiosErr,
    });
  }

  const errorEnvelope = (json as Partial<ApiErrorEnvelope> | undefined)?.Error;
  if (errorEnvelope) {
    throw new BookingChainError({
      step,
      endpoint,
      message: `Upstream API error ${errorEnvelope.ErrorCode}: ${errorEnvelope.ErrorMessage}`,
      httpStatus,
      apiErrorCode: errorEnvelope.ErrorCode,
      raw: json,
    });
  }

  const statusCode = (json as { statusCode?: string } | undefined)?.statusCode;
  if (statusCode && statusCode !== "OK") {
    throw new BookingChainError({
      step,
      endpoint,
      message: `API returned statusCode="${statusCode}"`,
      httpStatus,
      apiStatusCode: statusCode,
      raw: json,
    });
  }

  return json as TRes;
}

// ===================== Step 1: AirSellFromRecommendationV2 =====================

export async function airSellFromRecommendation(
  req: AirSellFromRecommendationV2Request,
): Promise<AirSellFromRecommendationV2Response> {
  return callBookingApi<
    AirSellFromRecommendationV2Request,
    AirSellFromRecommendationV2Response
  >("AirSellFromRecommendationV2", req);
}

// ===================== Step 2: PNRAddMultiElementsPassengerV2 =====================

export async function addPassengers(
  req: PNRAddMultiElementsPassengerV2Request,
): Promise<PNRAddMultiElementsPassengerV2Response> {
  return callBookingApi<
    PNRAddMultiElementsPassengerV2Request,
    PNRAddMultiElementsPassengerV2Response
  >("PNRAddMultiElementsPassengerV2", req);
}

// ===================== Step 3: FarePricePNRWithBookingClassV2 =====================

// ===================== Step 4: TicketCreateTSTFromPricing =====================

export async function createTst(
  req: TicketCreateTSTFromPricingRequest,
): Promise<TicketCreateTSTFromPricingResponse> {
  return callBookingApi<
    TicketCreateTSTFromPricingRequest,
    TicketCreateTSTFromPricingResponse
  >("TicketCreateTSTFromPricing", req);
}

// ===================== Step 5: PNRAddMultiElementsSavePNR =====================

export async function savePnr(
  req: PNRAddMultiElementsSavePNRRequest,
): Promise<PNRAddMultiElementsSavePNRResponse> {
  return callBookingApi<
    PNRAddMultiElementsSavePNRRequest,
    PNRAddMultiElementsSavePNRResponse
  >("PNRAddMultiElementsSavePNR", req);
}
