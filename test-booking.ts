/**
 * Manual smoke test for the booking chain — hits the real UAT wrapper.
 * Run with: npx tsx test-booking.ts   (or: npx ts-node test-booking.ts)
 */

import {
  BookingChainError,
  createBooking,
  CreateBookingInput,
} from "./booking-service";

const input: CreateBookingInput = {
  requestBase: {
    officeId: "BKKTG25Z1",
  },
  tripType: "OW",
  adults: 1,
  children: 0,
  infants: 0,
  departureFlights: [
    {
      departureCity: "BKK",
      departureDateTime: "2026-10-08T08:00:00",
      arrivalCity: "SIN",
      arrivalDateTime: "2026-10-08T11:15:00",
      companyCode: "TG",
      flightNumber: "403",
      RBDCode: "W",
    },
  ],
  returnFlights: [
    {
      arrivalCity: "BKK",
      RBDCode: "W",
      companyCode: "TG",
      arrivalDateTime: "2026-10-14T09:20:00",
      flightNumber: "402",
      departureCity: "SIN",
      departureDateTime: "2026-10-14T08:00:00",
    },
  ],
  passengers: [
    {
      paxType: "ADT",
      titleName: "MR",
      firstName: "SOMCHAI",
      lastName: "TESTPASSENGER",
      DOB: "0001-01-01T00:00:00",
      withADT: 0,
    },
  ],
  contactList: [
    {
      email: "devgroup@aisoftthailand.com",
      mobileNumber: "0812345678",
    },
  ],
  currencyCode: "THB",
  ticketTimeLimitDate: "2026-07-21T20:00:00.0213078+07:00",
  departFlightSegmentCount: 0,
  returnFlightSegmentCount: 0,
};

async function main() {
  // console.log("Running booking chain with input:");
  // console.log(JSON.stringify(input, null, 2));

  try {
    const result = await createBooking(input);
    console.log("\nBooking succeeded. Record locator:", result.recordLocator);
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    if (err instanceof BookingChainError) {
      console.error(
        `\nBooking chain failed at step "${err.step}" (${err.endpoint})`,
      );
      console.error("Message:", err.message);
      console.error("HTTP status:", err.httpStatus);
      console.error("API status code:", err.apiStatusCode);
      console.error("API error code:", err.apiErrorCode);
      console.error("Raw response:", JSON.stringify(err.raw, null, 2));
    } else {
      console.error("\nUnexpected error:", err);
    }
  }
}

main();
