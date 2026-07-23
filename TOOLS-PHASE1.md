# Amadeus AI Copilot — Tool Definitions (เฟส 1)

> **Scope:** เฟส 1 จบที่ "ได้ PNR" — user ออกตั๋วเอง (tools ที่ `x-phase: 2` เช่น `place_pnr_for_ticketing`, `check_ticketing_status` ไม่รวมในเอกสารนี้)
>
> **Base URL (UAT):** `https://cod-flight-api-uat.azurewebsites.net/API/` (wrapper จัดการ auth/WSAP; office = bookingOID เช่น `BKKTG25Z1`)
>
> **Conventions:** `x-mapping` = endpoint จริง · `x-requires-confirmation` = ต้องให้คนยืนยันก่อนเรียก · `x-money-gate` = จุดใช้เงิน · `RequestBaseM` inject โดย orchestrator

---

## Booking chain (ลำดับตายตัว ใน session เดียว)

```
AirSellFromRecommendationV2        → ขาย segment (เช็ค statusCode=OK)
  → PNRAddMultiElementsPassengerV2  → ใส่ผู้โดยสาร
  → FarePricePNRWithBookingClassV2  → ตีราคา PNR จริง
  → TicketCreateTSTFromPricing      → สร้าง TST
  → PNRAddMultiElementsSavePNR      → optionCode="11", End=true → ได้ record locator
```

ลำดับนี้ตายตัวและต้องอยู่ใน session เดียวกันตลอด (`create_booking` ด้านล่างคือ tool ที่ wrap ทั้งเชนนี้)

---

## 1. `search_flights`

ค้นหาไฟลท์+ราคาตามเส้นทาง/วัน/จำนวนผู้โดยสาร คืน recommendation ให้ AI จัดอันดับเสนอลูกค้า ยิงซ้ำได้ ปลอดภัย

- **x-mapping:** `FareMasterPricerTravelBoardV8` (เสริม: `FareMasterPricerCalendar`, `AirMultiAvailability`)
- **x-returns:** recommendation พร้อม segment (`companyCode`/`flightNumber`/`RBDCode`/`fareBasis`/times) เก็บไว้ใช้ซ้ำใน `price_quote` / `create_booking`

**Input**

| Field | Type | หมายเหตุ |
|---|---|---|
| `tripType` | `OW` \| `RT` \| `MC` | required |
| `origin`, `destination` | string | เช่น BKK — required |
| `departureDate` | date | required |
| `returnDate` | date | เฉพาะ RT |
| `multiCityLegs` | array\<{origin, destination, date}\> | เฉพาะ MC |
| `adults` | integer (min 1, default 1) | required |
| `children`, `infants` | integer (min 0, default 0) | |
| `cabinClass` | `ECONOMY`\|`PREMIUM_ECONOMY`\|`BUSINESS`\|`FIRST` | |
| `currencyCode` | string (default `THB`) | |
| `noOfRecommendation` | integer (default 20) | |
| `preferences` | object | `includeAirlines`, `excludeAirlines`, `preferAirlines`, `nonstopOnly`, `directOnly`, `refundableOnly`, `noPenaltyOnly`, `flexibleDateDays`, `excludeLCC` |

---

## 2. `price_quote`

ตีราคาไฟลท์ที่เลือกแบบ ghost (ไม่สร้าง PNR) ยืนยันราคาก่อนจอง ปลอดภัย ไม่กระทบ ticketing time limit/look-to-book

- **x-mapping:** `FareInformativePricingWithoutPNR` (หรือ `...BestPricing...`)
- **x-returns:** `base` = fareAmount qualifier B, `total` = qualifier 712, fare condition เป็น free text ใน `textData[]`, `fareBasis` = `segmentLevelGroup[].fareBasis.rateClass`. คืน `Session` (InSeries) → ใช้ต่อใน `get_fare_rules`

**Input**

| Field | Type | หมายเหตุ |
|---|---|---|
| `tripType` | `OW`\|`RT`\|`MC` | required |
| `adults` | integer (min 1) | required |
| `children`, `infants` | integer (min 0) | |
| `departureFlights` | `flightSegmentList` | required |
| `returnFlights` | `flightSegmentList` | เฉพาะ RT |
| `multiFlights` | `flightSegmentList` | เฉพาะ MC |
| `currencyCode` | string (default `THB`) | |
| `corporateCode` | string | |
| `requestLowestFare` | boolean (default true) | |

---

## 3. `get_fare_rules`

ดึงกฎ fare (เปลี่ยน/ค่าปรับ/refund/กระเป๋า) ให้ AI แปลเป็นภาษาไทยและเตือนก่อนตัดสินใจ

- **x-mapping:** `MiniRuleGetFromRecV2` (มี `languageCode`); `FareCheckRules` (ละเอียดราย category)
- **x-returns:** `MiniRule_GetFromRecReply` กฎแยกหมวด (type FC/PA/PU/ST) — **ต้องอยู่ใน session ต่อจาก `price_quote`**

**Input**

| Field | Type | หมายเหตุ |
|---|---|---|
| `session` | object | **required** — Session จาก `price_quote` (chain เดียวกัน) |
| `uniqueReference` | string (default `ALL`) | |
| `referenceType` | string (default `FRN`) | |
| `languageCode` | string (default `US`) | |
| `categoryCodes` | array\<string\> | FareCheckRules: `16`=Penalties, `33`=Refund, `31`=Change |

---

## 4. `create_booking`

สร้าง PNR จริงจากไฟลท์+ผู้โดยสาร (stateful chain เดียว) — **ต้องให้คนยืนยันก่อนเรียกเสมอ**. สร้าง PNR = ผูก inventory + ticketing time limit เดิน แต่ยังไม่เสียเงิน (เฟส 1 user ออกตั๋วเอง)

- **x-mapping:** `AirSellFromRecommendationV2/V3` → `PNRAddMultiElementsPassengerV2` → `FarePricePNRWithBookingClassV2` → `TicketCreateTSTFromPricing` → `PNRAddMultiElementsSavePNR` (`optionCode=11`, สุดท้าย, `End=true`)
- **x-returns:** record locator = `PNR_Reply.pnrHeader.reservationInfo.reservation.controlNumber` (เช่น `EVCVU9`) คืนที่ SavePNR
- **x-requires-confirmation:** `true`
- **x-stateful:** `true`
- ⚠️ ราคาจริงจาก PricePNR อาจต่างจาก ghost quote → เทียบและแจ้ง user ก่อน save

**Input**

| Field | Type | หมายเหตุ |
|---|---|---|
| `tripType` | `OW`\|`RT`\|`MC` | required |
| `adults`, `children`, `infants` | integer | |
| `departureFlights` | `flightSegmentList` | **required** |
| `returnFlights` / `multiFlights` | `flightSegmentList` | ตามชนิด trip |
| `passengers` | array | **required** — `paxType`(ADT/CHD/INF), `titleName`, `firstName`\*, `middleName`, `lastName`\*, `DOB`(จำเป็นสำหรับ CHD/INF), `infantPaxRef`, `frequentFlyerAirline/Number`, `passport{identityDocID, issuingCountryCode, citizenshipCountryCode, genderCode, expiryDate, birthdate}` (\*ตรง passport) |
| `contact` | object | **required** — `email`, `mobileNumber` |
| `ticketTimeLimitDate` | date-time | |
| `remarks` | array\<string\> | |

---

## 5. `retrieve_pnr`

ดึง PNR เพื่อสรุป/Health Check (เตือน contact ขาด, ticketing time limit ใกล้, ชื่อไม่ครบ, SSR/seat) ใช้ได้ทั้ง PNR ใหม่และเก่า

- **x-mapping:** `PNRRetrieve` (req: `pnrNumber` + `rtType=2`)
- **x-returns:** `PNR_Reply`: `controlNumber`, `segments`, contacts = `dataElementsIndiv[].otherDataFreetext.longFreetext`, ticketing time limit = `ticketElement.ticket{indicator:TL, date, time, officeId}`

**Input**

| Field | Type | หมายเหตุ |
|---|---|---|
| `pnrNumber` | string | |
| `firstName`, `surName` | string | |

---

## `$defs`

### `flightSegmentList`

segment ของทิศทางนั้น (`fareBasis` + `RBD` มาจากผล search)

| Field | Type | หมายเหตุ |
|---|---|---|
| `departureCity`, `arrivalCity` | string | required |
| `companyCode`, `flightNumber` | string | required |
| `RBDCode` | string | required |
| `departureDateTime` | date-time | required |
| `arrivalDateTime` | date-time | |
| `fareBasis` | string | |
