/**
 * Booking and agenda rules shared with the web app (apps/web/src/lib/bookings.ts), so "Leave by",
 * countdowns and the done / now / next states read the same on the phone.
 */
export {
  BOOKING_TYPES,
  BOOKING_TYPE_ORDER,
  FILTER_GROUPS,
  MAX_UPLOAD_BYTES,
  SOURCE_LABEL,
  agendaStates,
  bookingPrice,
  bookingRows,
  bookingWhen,
  endsAt,
  shownEnd,
  dayHeading,
  fileExt,
  fileLinkText,
  fileSize,
  groupRowsByDay,
  localDayLong,
  localDayTime,
  countdown,
  dayShift,
  daysFrom,
  arrival,
  departure,
  directions,
  legAt,
  duration,
  duringPart,
  inDays,
  isOver,
  leaveBy,
  liveState,
  localDate,
  localDay,
  localTime,
  missingList,
  reminderWhen,
  splitReminders,
  untilTime,
  type AgendaState,
  type BookingDraft,
  type BookingRow,
  type UploadResult,
} from '../../../web/src/lib/bookings';

/** The booking form's state and its mapping to the API, the same as the web's form. */
export {
  formProblems,
  formStateFrom,
  toBookingInput,
  type BookingFormState,
  type CarState,
  type LegState,
} from '../../../web/src/pages/bookings/formState';

export { costText } from '../../../web/src/lib/planCost';
export {
  backupsById,
  fromSuggestion,
  hourOf,
  ideasKey,
  keptIdeas,
  lookUpUrl,
  MAX_BACKUPS,
  planAt,
  slotOf,
  takesBackups,
  type Idea,
  type NewPlanTime,
} from '../../../web/src/lib/backups';

/** Pins at the same spot fan out on a small circle, as on the web map. */
export { spread } from '../../../web/src/pages/itinerary/mapPins';

/** The expense list's filters and search, the same as the web's. */
export {
  categoryLabel,
  categoryOptions,
  filterExpenses,
  filterSummary,
  isFiltered,
  NO_FILTER,
  whoseOptions,
  type ExpenseFilter,
  type FilterableExpense,
} from '../../../web/src/lib/expenseFilters';

/** Expense categories: the usual five, the trip's own and how each looks, the same as the web's. */
export {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryChoices,
  categoryLook,
  firstFew,
  followCategory,
  MAX_CATEGORY_NAME,
  nextColor,
  sameLook,
  suggestIcon,
  takenName,
  USUAL_CATEGORIES,
  type CategoryLook,
  type TripCategory,
} from '../../../web/src/lib/categories';

/** Cents math for live expense previews, the same as the web's (the server re-validates). */
export {
  centsToDecimal,
  convertCents,
  equalShares,
  isValidRate,
  parseCents,
} from '../../../web/src/lib/money';

/** An expense's saved values as the expense form's starting state, the same as the web's edit. */
export { formFromExpense, type EditableExpense } from '../../../web/src/pages/expenses/editing';

/** Who may delete, edit or switch an expense, the same as the web's. */
export {
  canChangeExpense,
  canDeleteExpense,
  switchLockReason,
} from '../../../web/src/lib/expensePermissions';

/** The budget in one line ("Left today · €27.80") for the Overview, the same as the web's. */
export { budgetLine, myBudgetLine } from '../../../web/src/lib/budget';

/** Amounts in the viewer's home currency ("≈ ₪730.00"), the same as the web's. */
export { inHome, shareInHome, type HomeRate } from '../../../web/src/lib/home';

/** Every currency an expense can be paid in, the trip's common ones first. */
export { currencyOptions } from '../../../web/src/lib/currencies';

/** Spending stats' day chart and Average per day wording, the same as the web's. */
export {
  averageNote,
  barReads,
  dayChart,
  dayReadout,
  budgetPerDayLine,
  leftOutNote,
  statsSummary,
  type ChartBucket,
  type ChartDays,
  type DayBar,
  type NotInAverage,
} from '../../../web/src/lib/spendingStats';

/** The Add and Edit activity form's fields, checks and time suggestions, the same as the web's. */
export {
  activityDirections,
  activityInput,
  checkActivity,
  durationsWith,
  linkText,
  firstFreeSlot,
  nextFreeTime,
  type Fitting,
  type ActivityValues,
} from '../../../web/src/lib/activityForm';

/** Morning, Afternoon or Evening in place of a time, the same as the web's. */
export {
  hourPassed,
  PART_OF_DAY,
  partLabel,
  partOptions,
  partUntil,
  timeListOpensAt,
  whenText,
  type PartOfDay,
  type PlanTime,
} from '../../../web/src/lib/partOfDay';

/** Who's joining a plan: whether it asks, the answers after a change, who hasn't said, and names in order. */
export { asksWho, nameList, notAnswered, withAnswer } from '../../../web/src/lib/joining';

/** The day's stops as one route in Google Maps, the same as the web's. */
export {
  atTime,
  bookedPoint,
  bookingStop,
  dayFlight,
  dayRoute,
  legRoute,
  MAX_STOPS,
  planStop,
  routeAfter,
  stillToGo,
  wayHome,
  type Ride,
  type RoutePlace,
  type RoutePoint,
} from '../../../web/src/lib/dayRoute';
export { dayRouteText } from '../../../web/src/lib/dayRouteText';

/** The day plan's words and rules, the same as the web's. */
export {
  canArrange,
  getAroundLabel,
  getAroundOptions,
  legText,
  paceLabel,
  paces,
  planSummary,
  planSummaryParts,
  timeRange,
} from '../../../web/src/pages/itinerary/planText';
export {
  besidesTravel,
  bookedAbout,
  bookedLine,
  bookingsAmong,
  dayCheckNote,
  drivesRental,
  fixedBooking,
  planClaims,
  stopFits,
  stopLength,
  stopWhen,
  suggestedAbout,
  undoOrder,
  wayText,
  whyNoArrange,
  type SavedTimes,
} from '../../../web/src/pages/itinerary/stopText';
export { shownBookings } from '../../../web/src/pages/itinerary/timeline';
export { legEnds } from '../../../web/src/pages/itinerary/legEnds';

/** Private documents: their types and fields, the form and how they are worded, the same as the web's. */
export {
  audienceDetails,
  audienceOf,
  audienceText,
  documentFilesPath,
  canFillIn,
  changeType,
  documentFormFrom,
  documentName,
  documentProblem,
  documentReadFields,
  documentReadPath,
  DOCUMENT_CODES,
  DOCUMENT_TYPE_ORDER,
  copyOf,
  fromOtherTrips,
  fieldMark,
  answered,
  DocumentGone,
  isGone,
  showsExtras,
  checkElsewhere,
  FileRefused,
  SLOW_MS,
  isolateNumbers,
  listName,
  nextStep,
  removeSent,
  refusesFile,
  uploadId,
  somethingTyped,
  fillFromFile,
  insuranceForOverview,
  newDocument,
  documentWarning,
  typedWarning,
  formState,
  newDocumentId,
  saveDocument,
  setAsideLines,
  savedText,
  acceptFiles,
  deleteQuestion,
  endsSoonAfter,
  foldedWarning,
  lacksCountryCode,
  phoneToCall,
  validityText,
  type Audience,
  type DocumentFormState,
  type DocumentReading,
  type RefusedFile,
  type FieldMarks,
  type Fill,
  type ReadField,
  type SetAside,
  type TypedForm,
} from '../../../web/src/lib/documents';

/** Import places: what the API found, and how it's shown and added, the same as the web's. */
export {
  addedLine,
  addLabel,
  chosenLine,
  fresh,
  isMany,
  missedLine,
  selectAll,
  toggled,
  googleUrl,
  looksLikePlaces,
  MAX_PLACES_TEXT,
  onGoogle,
  onlyMapsLinks,
  pictureProblem,
  placeArea,
  placesReadPath,
  readFields,
  takeBackAll,
  toImported,
  type FoundPlace,
  type PlacesFound,
} from '../../../web/src/lib/importPlaces';

/** The account anyone can try Ogdan with. */
export { isDemoAccount } from '../../../web/src/lib/demo';

/** The overview's drawn destination and its weather line, the same as the web's. */
export { BLOCK, lightAt, SCENE_HEIGHT, sceneFor, TEXT } from '../../../web/src/lib/scenes';
export {
  adviceNotes,
  backupNotes,
  dayIcon,
  dayNote,
  dayOption,
  dayReached,
  daySoon,
  dayUnknown,
  dayWeather,
  degreesText,
  forecastLabel,
  forecastReaches,
  forecastText,
  LATE_MS,
  orderAdvice,
  rainyDay,
  readForecast,
  WEATHER_EVERY_MS,
  weatherAdvice,
  weatherText,
  type Now,
  type TripForecast,
  type WeatherAdvice,
} from '../../../web/src/lib/weather';
