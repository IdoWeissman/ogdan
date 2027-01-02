import { prefixed } from '../hebrew';
import type { Translation } from '../translation';

const en = {
  title: 'Itinerary',
  subtitleMap: 'Where everything is. Pick a day to see its stops in order.',
  subtitleBoard:
    'Each day runs in time order. Drag an activity to another day; ones without a time can be reordered.',
  unplanned: 'Unplanned',
  noDayYet: 'No day yet',
  dayN: (n: number) => `Day ${n}`,
  moveFailed: "Couldn't move that activity — it's back where it was.",
  proposeIdea: 'Propose an idea',
  addActivity: 'Add activity',
  loadFailed: "We couldn't load the itinerary.",
  noDays: 'No days yet',
  noDaysBody:
    "This trip has no dates, so there's nothing to lay out by day. Ideas can still be proposed and voted on.",
  goToProposals: 'Go to proposals',
  view: 'Itinerary view',
  board: 'Board',
  map: 'Map',
  bookings: (n: number) => `${n} ${n === 1 ? 'booking' : 'bookings'}`,
  activities: (n: number) => `${n} ${n === 1 ? 'activity' : 'activities'}`,
  moveToAnother: 'Move to another day',
  moveToPlaceholder: 'Choose a day',
  today: 'Today',
  todaySuffix: ', today',
  nothingPlanned: 'Nothing planned yet',
  nothingPlannedBody: 'Add an activity, or propose an idea for the group to vote on.',
  skipToDay: (day: string) => `Skip to ${day}`,
  moreIssues: (n: number) => `+${n} more`,
  doneEarlier: (n: number) => `${n} done earlier`,
  orPropose: 'Or propose an idea for the group',
  pickFromIdeas: "Pick from the group's ideas",
  dropHere: 'Drop here',
  dragToMove: (title: string) => `Drag to move ${title}`,
  /** Screen-reader prefixes on a card. */
  doneSr: 'Done: ',
  nowSr: 'Happening now: ',
  nextSr: 'Next: ',
  now: 'Now',
  next: 'Next',
  anyTime: 'Any time',
  /** A plan's rough time, in place of an exact one. */
  parts: { MORNING: 'Morning', AFTERNOON: 'Afternoon', EVENING: 'Evening' },
  partEnds: { MORNING: '12:00', AFTERNOON: '18:00', EVENING: 'midnight' },
  untilEnd: (end: string) => `Until ${end}`,
  placeDetails: 'Place details',
  placeDetailsFor: (title: string) => `: place details for ${title}`,
  perPerson: (amount: string) => `${amount} pp`,
  free: 'Free',
  addedBy: (name: string) => `Added by ${name}`,
  booked: 'Booked',
  bookingSr: (label: string) => `${label} booking: `,
  timeMissing: 'Time not set',
  drag: {
    instructions:
      'To move an activity to another day, press Space to pick it up, press Left or Right to change the day, then Space to drop it or Escape to cancel. Within a day, the time sets the order; activities without a time can be reordered.',
    activity: 'activity',
    noDay: 'no day',
    position: (day: string, i: number, n: number) => `${day}, position ${i} of ${n}`,
    pickedUp: (title: string, position: string) => `Picked up ${title}. ${position}.`,
    over: (title: string, day: string) => `${title} is over ${day}.`,
    notOver: (title: string) => `${title} is no longer over a day.`,
    dropped: (title: string, day: string) => `Dropped ${title} on ${day}.`,
    droppedNowhere: (title: string) => `Dropped ${title}.`,
    cancelled: (title: string, day: string) => `Cancelled. ${title} is back on ${day}.`,
  },
  strips: {
    stay: 'Stay: ',
    car: 'Rental car: ',
    checkIn: (time: string, title: string) => `Check-in${time ? ` ${time}` : ''} · ${title}`,
    checkOut: (time: string, title: string) => `Check-out${time ? ` ${time}` : ''} · ${title}`,
    night: (n: number, of: number, title: string) => `Night ${n} of ${of} · ${title}`,
    carDay: (n: number, of: number, title: string, returns: string | null) =>
      `Day ${n} of ${of} · ${title}${returns ? ` · return ${returns}` : ''}`,
    pickUp: 'Pick up',
    return: 'Return',
  },
  ribbon: {
    label: 'Trip days',
    bookings: (n: number) => `${n} booking${n === 1 ? '' : 's'}`,
    activities: (n: number) => `${n} activit${n === 1 ? 'y' : 'ies'}`,
    onScreen: ', on screen',
    nothingPlanned: 'Nothing planned',
    noDay: 'No day',
  },
  /** Add and Edit share one form, on the web and in the phone app. */
  form: {
    addTitle: 'Add activity',
    editTitle: 'Edit activity',
    what: 'What',
    whatPlaceholder: 'e.g. Time Out Market, or Pack day',
    day: 'Day',
    today: (date: string) => `Today · ${date}`,
    noDay: 'Unplanned, no day yet',
    time: 'Time',
    takes: 'Takes',
    lengthNotSet: 'Not set',
    costPp: (symbol: string) => `Cost pp (${symbol})`,
    location: 'Location',
    locationPlaceholder: 'Neighbourhood or address',
    notes: 'Notes',
    notesPlaceholder: 'What to bring, who booked it, where to meet',
    link: 'Link',
    linkPlaceholder: 'Tickets, menu or website',
    addDetails: 'Add notes or a link',
    adding: 'Adding…',
    add: 'Add to itinerary',
    save: 'Save changes',
    needsTitle: 'Say what the activity is.',
    badCost: 'Enter the cost as a number, like 12 or 12.50.',
    badLink: 'Enter a web address, like example.com/tickets.',
    bookedFixed: 'The day and time come from the booking. Change them there.',
    added: (day: string) => `Added to ${day}.`,
    addedOver: (day: string) => `Added to ${day}, with the plans done earlier.`,
    saved: 'Changes saved.',
    savedOver: 'Changes saved. It’s now with the plans done earlier.',
    saveFailed: "Couldn't save the changes. Please try again.",
  },
  /** Who's joining a plan: each person's own in or out, on the web and in the phone app. */
  joining: {
    title: "Who's joining",
    in: "I'm in",
    out: "I'm out",
    joining: 'Joining',
    notJoining: 'Not joining',
    noAnswer: 'No answer yet',
    /** Once the plan is over: a record, nothing left to answer. */
    titleOver: 'Who joined',
    joined: 'Joined',
    didntJoin: "Didn't join",
    neverSaid: "Didn't say",
    you: 'You',
    /** On a plan's card or row. */
    youreOut: "You're out",
    /** One line for what's on now and the viewer is out of; `until` when its end is known. */
    nowWithoutYou: (title: string, until: string | null) =>
      `Now, without you${until ? ` until ${until}` : ''}: ${title}`,
    /** Takes the viewer's own answer back. */
    clear: 'Clear my answer',
    /** My plans, today, when nothing the viewer is in on is left. */
    nothingElse: 'Nothing else for you today.',
    ask: "Who's in?",
    /** Instead, while the viewer hasn't said. */
    askYou: 'You in?',
    joiningSr: (names: string) => `Joining: ${names}`,
    failed: "Couldn't save your answer. Please try again.",
    /** The filter that hides the plans the viewer is out of. */
    mine: 'My plans',
    hidden: (n: number) => `${n} hidden: you're not joining`,
    show: 'Show',
    /** A plan just answered "out" while the filter is on. */
    leftOut: (title: string) => `${title} is hidden from My plans.`,
  },
  /** What to do instead of a plan, at the same time, when it can't happen. */
  backups: {
    title: 'Backups',
    hint: "What to do at this time if the plan can't happen.",
    /** After the hint, for a group: what a switch does to the others. */
    forEveryone: 'Switching changes the plan for everyone, and asks again who’s in.',
    count: (n: number) => `${n} ${n === 1 ? 'backup' : 'backups'}`,
    /** The only one goes by its name. */
    named: (title: string) => `Backup: ${title}`,
    nth: (i: number, n: number) => (n === 1 ? 'Backup' : `Backup ${i} of ${n}`),
    plan: (n: number) => `Plan · ${n} ${n === 1 ? 'backup' : 'backups'}`,
    /** Read out when the card is back on its plan. */
    showsPlan: (title: string) => `Plan: ${title}`,
    nextOne: 'Next backup',
    backToPlan: 'Back to the plan',
    /** Between the options on a plan's card; `title` is the plan's. */
    previousFor: (title: string) => `Previous option for ${title}`,
    nextFor: (title: string) => `Next option for ${title}`,
    instead: 'Do this instead',
    switching: 'Switching…',
    /** Said before the switch, when the plan has a booking. */
    bookingStays: (plan: string) => `Switching doesn’t cancel the booking for ${plan}.`,
    /** On what's done instead of a booked plan; opens the booking. */
    stillBooked: (title: string) => `${title} is still booked`,
    /** In the add form, once it would be on at the same time as another plan. */
    taken: (plan: string, when: string) => `Already planned around then: ${plan}, ${when}.`,
    takenFull: (plan: string, max: number) =>
      `${plan} is planned around then, and already has ${max} backups.`,
    asBackup: 'Add this as a backup',
    /** After a button's words, for screen readers: what it's about. */
    forTitle: (title: string) => `: ${title}`,
    /** On an opened backup: the plan it's for. */
    inCaseOf: (plan: string) => `A backup, in case ${plan} can’t happen.`,
    add: 'Add a backup',
    addSubmit: 'Add backup',
    editTitle: 'Edit backup',
    sameTime: (plan: string, when: string) => `Same time as ${plan}: ${when}.`,
    full: (max: number) => `That’s ${max} backups, as many as a plan can have.`,
    /** `group`: others are on the trip too; `booked`: the plan before, when it had a booking. */
    switched: (title: string, group: boolean, booked?: string | null) =>
      `${title} is now the plan${group ? ' for everyone' : ''}.${
        booked ? ` The booking for ${booked} isn’t cancelled.` : ''
      }`,
    /** Takes a switch back. Not Hebrew's usual word, which is also "cancel" and stands by a booking. */
    undoSwitch: 'Undo',
    switchFailed: "Couldn't switch plans. Please try again.",
    added: (title: string) => `${title} is now a backup.`,
    addFailed: "Couldn't add the backup. Please try again.",
    removedWith: (title: string, n: number) =>
      `${title} and its ${n === 1 ? 'backup' : `${n} backups`} removed.`,
    pickTitle: 'Pick a backup',
    pickHint: 'It moves from Proposals to this plan. Nobody needs to vote on it.',
    noIdeas: 'No open ideas right now',
    noIdeasBody: 'Ideas the group is still voting on show up here.',
    ideasFailed: "We couldn't load the ideas.",
    /** The AI's ideas for backups. */
    suggest: 'Suggest an activity',
    suggesting: (plan: string) => `Finding things to do instead of ${plan}…`,
    /** What the ideas are for: the plan, and when it is. */
    insteadOf: (plan: string, when: string | null) =>
      when ? `${when}, instead of ${plan}` : `Instead of ${plan}`,
    /** While it asks: the answer is kept. */
    safeToClose: 'You can close this. We’ll tell you when the ideas are here.',
    /** That, once it's closed. */
    ready: (n: number, plan: string) => `${n} backup ${n === 1 ? 'idea' : 'ideas'} for ${plan}.`,
    /** `more`: some were there already. */
    notReady: (plan: string, more: boolean) =>
      more ? `Couldn’t get more ideas for ${plan}.` : `No backup ideas for ${plan} yet.`,
    seeIdeas: (n: number) => (n === 1 ? 'See it' : 'See them'),
    seeWhy: 'See why',
    /** First in the form: the name alone could mean suggesting one to the group. */
    byAi: 'The AI suggests what to do at this time, and you choose.',
    /** In the form, when the plan is in the rain: `weather` is the note on it, "Rain expected at this time". */
    indoors: (weather: string) => `${weather}, so the AI looks indoors.`,
    /** When the day's questions are running out. */
    questionsLeft: (n: number) =>
      n === 0
        ? 'No AI questions left today. Try again tomorrow, or write your own.'
        : `${n} AI ${n === 1 ? 'question' : 'questions'} left today, for this and Ask.`,
    /** Instead of asking the AI. */
    writeOwn: 'Write my own',
    /** For screen readers, once they're listed. */
    arrived: (n: number, more: boolean) =>
      `${n}${more ? ' more' : ''} ${n === 1 ? 'idea' : 'ideas'}.`,
    /** `hours`: some are known to be open then; `noPlace`: some are at no set place. */
    suggestHint: (room: number, hours: boolean, noPlace: boolean) =>
      `Ideas from the AI. Choose ${room === 1 ? 'one' : `up to ${room}`}. Check prices${
        hours ? ' and holiday hours' : ''
      } before you go.${
        noPlace ? ' Where there’s no set place, you can choose one after adding it.' : ''
      }`,
    /** Asked before the AI suggests anything. */
    feelLike: 'What do you feel like?',
    feelLikeHint: 'Choose as many as you like, or none for anything that fits.',
    kinds: {
      FOOD: 'Food & drink',
      CULTURE: 'Museums & culture',
      SHOWS: 'Music & shows',
      NATURE: 'Outdoors',
      SHOPPING: 'Shops & markets',
      ACTIVE: 'Something active',
      RELAX: 'Something calm',
      KIDS: 'Good for kids',
    },
    note: 'Anything else? (optional)',
    noteHint: 'For example, easy with a stroller.',
    suggestSubmit: 'Suggest activities',
    /** In the form, when there are ideas already. */
    replaces: 'New ideas replace the ones you didn’t tick.',
    /** Before why asking for something else didn't work: the ideas listed are for what was asked before. */
    failedFor: (why: string) => `For your new search: ${why}`,
    /** Over the ideas: what they were asked for, or null for anything; `indoors`: with rain expected. */
    lookingFor: (what: string | null, indoors: boolean) =>
      `Looking for: ${what ?? 'anything that fits'}${
        indoors ? ', under a roof because of the weather' : ''
      }`,
    changeWishes: 'Change',
    /** The rest of that button's name, for screen readers. */
    changeWishesOf: ' what to look for',
    changeSearch: 'Change what to look for',
    backToIdeas: 'Back to the ideas',
    /** What Google Maps says about an idea. `hour` is null for a plan without an exact time. */
    openAt: (hour: string | null) => `Open ${hour ? `at ${hour}` : 'then'} on Google Maps`,
    hoursUnknown: 'On Google Maps, hours not known',
    notChecked: 'Couldn’t be checked on Google Maps',
    /** Pastry shops around a street, or fado somewhere: there's no one place to check. */
    area: 'No set place',
    /** On a backup without one: opens its form. */
    choosePlace: 'Choose a place',
    /** How far an idea is from the plan, in a straight line. */
    metresAway: (n: number) => `about ${n} m from the plan`,
    kmAway: (n: number) => `about ${n} km from the plan`,
    /** A search on Google Maps. */
    lookUp: 'Look it up',
    /** On a backup the AI suggested, until someone edits it. */
    aiIdea: 'AI idea',
    aiIdeaOpen: 'AI idea, hours checked',
    aiCheck:
      'The AI suggested this. Check that it’s open at this time. Editing it removes this note.',
    aiCheckOpen:
      'The AI suggested this. Google Maps had it open at this time when it was added. Editing it removes this note.',
    /** Before a length: nobody measured it. */
    about: (length: string) => `about ${length}`,
    suggestMore: 'Suggest others',
    addChosen: (n: number) =>
      n === 0 ? 'Add backups' : `Add ${n} ${n === 1 ? 'backup' : 'backups'}`,
    noMoreRoom: (max: number) => `No room for more: a plan can have ${max} backups.`,
    addedFor: (n: number, plan: string) =>
      `${n} ${n === 1 ? 'backup' : 'backups'} added for ${plan}.`,
    /** Undo of adding the AI's ideas. */
    takenBack: (n: number) =>
      `${n === 1 ? 'Backup' : 'Backups'} removed. The AI’s ideas are still there.`,
    suggestFailed: "Couldn't get suggestions. Please try again.",
  },
  /** An opened plan: everything about it, and what can be done with it. */
  sheet: {
    when: 'When',
    takes: 'Takes',
    where: 'Where',
    cost: 'Cost',
    notes: 'Notes',
    link: 'Link',
    addedBy: 'Added by',
    booking: 'Booking',
    openBooking: 'Open the booking',
    edit: 'Edit',
    remove: 'Remove',
    removed: (title: string) => `${title} removed.`,
    removeFailed: "Couldn't remove it. Please try again.",
    restored: (title: string) => `${title} is back.`,
    restoreFailed: "Couldn't bring it back. Please try again.",
    undo: 'Undo',
    moved: (title: string, day: string) => `${title} moved to ${day}.`,
    movedUnplanned: (title: string) => `${title} moved to Unplanned.`,
    directionsFor: (title: string) => ` to ${title}`,
    opensNewTab: ' (opens in a new tab)',
  },
  plan: {
    paces: {
      RELAXED: { label: 'Relaxed', detail: 'Up to 3 stops, from 10:00, about 6 h out' },
      BALANCED: { label: 'Balanced', detail: 'Up to 5 stops, from 09:30, about 9 h out' },
      PACKED: { label: 'Packed', detail: 'Up to 7 stops, from 08:30, about 11 h out' },
    },
    getAround: { WALK_TRANSIT: 'Walk & transit', DRIVE: 'Drive' },
    pace: (label: string) => `${label} pace`,
    duration: (h: number, m: number) => (h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`),
    modes: { WALK: 'walk', TRANSIT: 'by transit', DRIVE: 'drive' },
    leg: (duration: string, mode: string, estimated: boolean) =>
      `${estimated ? 'About ' : ''}${duration} ${mode}`,
    travel: (duration: string) => `${duration} travel`,
    /** The span when the last stop has no set length: only the start is known. */
    from: (time: string) => `from ${time}`,
    dayCheck: (day: string, notes: string, summary: string) =>
      `Day plan for ${day}: ${notes ? `${notes}. ` : ''}${summary}`,
  },
  settings: {
    button: (full: string, canEdit: boolean) =>
      `Day planning: ${full}. ${canEdit ? 'Change' : 'See'} how days are planned`,
    saveFailed: "Couldn't save the planning settings.",
    title: 'Day planning',
    intro: 'The day checks and “Arrange this day” follow these for the whole trip.',
    pace: 'Pace',
    gettingAround: 'Getting around',
    save: 'Save',
    readOnly: 'Only editors and owners can change these.',
  },
  /** The day's stops as one route in Google Maps, on the web and in the phone app (lib/dayRouteText.ts). */
  route: {
    day: 'Directions for the day',
    rest: 'Directions for the rest of today',
    /** Nothing is left today but the way back to the stay. */
    back: (stay: string) => `Directions to ${stay}`,
    whereYouStay: 'Where you stay',
    /** Where the route starts and ends: a stay, or where a ride leaves. */
    ends: (from: string | null, to: string | null, back: boolean): string =>
      from
        ? `From ${from}${back ? ' and back' : to ? `, ending at ${to}` : ''}`
        : to
          ? `Ending at ${to}`
          : '',
    fromHere: (to: string | null): string => (to ? `From here, ending at ${to}` : 'From here'),
    stops: (n: number) => `${n}\u00a0${n === 1 ? 'stop' : 'stops'}`,
    /** The board's narrow column: one line, before how many stops. */
    short: 'Directions',
    shortRest: 'Rest of today',
    byCar: 'by car or taxi',
    onFoot: 'on foot',
    /** The board's second line: what the names and reasons are, the day plan says. */
    leavesOut: (n: number) => `leaves out ${n} ${n === 1 ? 'stop' : 'stops'}`,
    /** A flight or a train the route starts after, stops before, or leaves out between its parts. */
    after: (ride: string) => `after ${ride}`,
    until: (ride: string) => `until ${ride}`,
    /** It ends where that ride leaves. */
    forRide: (ride: string) => `for the ${ride}`,
    between: (rides: string) => `without the ride itself: ${rides}`,
    /** The one stop's title, or how many. */
    noPlace: (which: string | number): string =>
      typeof which === 'string'
        ? `leaves out ${which} (no place)`
        : `leaves out ${which} with no place`,
    alone: (which: string | number): string =>
      typeof which === 'string'
        ? `leaves out ${which} (one stop is no route)`
        : `leaves out ${which} stops on their own`,
    notJoining: (which: string | number): string =>
      typeof which === 'string'
        ? `leaves out ${which} (you're not joining)`
        : `leaves out ${which} you're not joining`,
    /** One link of a day that needs several; `from` when it isn't where the one before ended. */
    part: (n: number) => `Part ${n}`,
    partEnds: (from: string | null, to: string, isStop: boolean): string =>
      isStop
        ? from
          ? `From ${from}, last stop ${to}`
          : `Last stop: ${to}`
        : from
          ? `From ${from}, ending at ${to}`
          : `Ends at ${to}`,
    partBack: (stay: string) => `back to ${stay}`,
    partTo: (place: string) => `to ${place}`,
    opensNewTab: ' (opens Google Maps in a new tab)',
    /** The phone app. */
    opens: 'opens Google Maps',
    openFailed: "Couldn't open Google Maps.",
    /** Under the row in the day plan, when a travel row below goes by public transport. */
    byTransit:
      "For a bus or train, use a travel row below that has Directions: Google Maps can't plan public transport for several stops.",
    /** Under the row where the day has no travel rows. */
    byTransitPlans: 'For a bus or train, open a plan and use its Directions.',
  },
  dayPlan: {
    arranged: (day: string) => `${day} arranged.`,
    arrangeFailed: "Couldn't arrange the day. Nothing was changed.",
    restored: (day: string) => `${day} is back to the order it had.`,
    restoreFailed: "Couldn't bring the old order back. Please try again.",
    forEveryone: 'This changes the day for everyone on the trip.',
    was: (time: string) => `was ${time}`,
    needsPlaces: 'Add places to the plans to see travel times and arrange the day.',
    /** Why there is no Arrange this day. */
    cantArrange:
      'Arranging this day needs two plans with a place that aren’t booked or set for a part of the day.',
    title: (day: string) => `Day plan · ${day}`,
    freeFrom: (time: string) => ` · free from ${time}`,
    freeUntil: (time: string) => ` · free until ${time}`,
    inTimeOrder: (day: string) => `${day} in time order`,
    backToStay: (leg: string) => `${leg} back to where you stay`,
    toNextStay: (leg: string) => `${leg} to your next stay`,
    betterFailed: "Couldn't work out a better order. Try again.",
    working: 'Working it out…',
    arrange: 'Arrange this day',
    arrangeWhy: 'Suggests an order by route. Nothing changes until you use it.',
    travelEstimated: 'Travel times are estimates from distance. ',
    travelGoogle: 'Travel times and opening hours from Google, as of now. ',
    typicalNote: 'Lengths marked “typical” are usual for that kind of place.',
    typicalLength: (duration: string) => `About ${duration} (typical)`,
    noLength: 'Length not set',
    fromWhereYouStay: ' from where you stay',
    fromStop: (title: string) => ` from ${title}`,
    booked: 'Booked',
    withCar: ' · rental car',
    previousDay: 'Previous day',
    nextDay: 'Next day',
    bookedFixed: ' · booked, time fixed',
    anyTime: ' · any time',
    fitsAround: (time: string) => `fits around ${time}`,
    edit: 'Edit',
    changeTime: 'Change time',
    /** Under the weather on a plan: the way to its backups, by name when there is one. */
    seeBackups: (first: string, n: number) => (n === 1 ? `Backup: ${first}` : `See ${n} backups`),
    editFor: (title: string) => ` ${title}`,
    done: 'Done',
    suggested: 'Suggested order',
    fromStay: ' from the stay',
    stillToCheck: (list: string) => `Still to check after this: ${list}.`,
    applying: 'Applying…',
    useOrder: 'Use this order',
    keepOrder: 'Keep my order',
    bookedTimeFixed: 'Booked, time fixed',
  },
  mapView: {
    staying: 'Where you’re staying',
    stopA11y: (mark: string) => `Stop ${mark}: `,
    ideasNoDay: 'Ideas without a day',
    show: 'Show on the map',
    allDays: 'All days',
    todaySuffix: ' · today',
    platesAll: 'Plates read day · stop: 3·2 is the second stop on day 3.',
    platesDay: 'Plates number the day’s stops in time order.',
    empty: 'Nothing on the map yet',
    emptyBody:
      'Add an activity or propose an idea and pick a real place for it — it shows up here.',
    places: 'Places on the map',
    booked: (code: string) => `Booked · ${code}`,
    offMap: (n: number) =>
      n === 1
        ? '1 activity has no place yet, so it isn’t on the map. Open it and use Edit to pick one.'
        : `${n} activities have no place yet, so they aren’t on the map. Open one and use Edit to pick a place.`,
    failed: "The map couldn't load. The list still shows every place.",
  },
  /** Phone app only (keep the English as the app shows it: the smoke test reads some). */
  app: {
    dayLabel: (n: number, date: string) => `Day ${n} · ${date}`,
    noDaysYet: 'No days yet',
    addPlan: 'Add plan',
    editPlan: 'Edit plan',
    showAs: 'Show the day as',
    day: 'Day',
    placesFailed: "We couldn't load this day's places.",
    planFailed: "We couldn't load this day's plan.",
    nothingForDay: 'Nothing planned for this day yet.',
    addAPlan: 'Add a plan',
    /** Its screen's title, over which day it is. */
    dayPlan: 'Day plan',
    /** In place of the day check when it didn't load. */
    checkFailed: "We couldn't check this day's plan.",
    /** The day plan of a day that is gone (the trip's dates changed). */
    dayGone: "This day isn't on the trip anymore. Someone may have changed the dates.",
    unplannedCount: (n: number) => `Unplanned · ${n}`,
    unplannedBody: 'Plans without a day. Nothing here is lost.',
    sayWhat: 'Say what the plan is.',
    whatPlaceholder: 'Dinner at Time Out Market',
    mapEmpty:
      'Nothing on the map for this day yet. Add a plan or propose an idea with a real place, and it shows up here.',
    noPlaceDay: 'Nothing on this day has a place yet.',
    placeDetailsFor: (title: string) => `Place details for ${title}`,
    openInMapsFor: (title: string) => `Open ${title} in Google Maps`,
    offMap: (n: number) =>
      n === 1
        ? '1 plan has no place yet, so it isn’t on the map. Open it and tap Edit to pick one.'
        : `${n} plans have no place yet, so they aren’t on the map. Open one and tap Edit to pick a place.`,
    suggestionsDown: "Suggestions aren't available right now — type the place.",
    searching: 'Searching…',
    noMatches: 'No matches — any place works, just type it.',
    rated: (rating: string, count: string | null) =>
      `Rated ${rating} out of 5${count ? ` by ${count} people` : ''}`,
  },
  place: {
    fromGoogle: 'Details from Google, as of now.',
    loadFailed: "We couldn't load this place's details right now.",
    photoOf: (name: string) => `Photo of ${name}`,
    openNow: 'Open now',
    closedNow: 'Closed now',
    hideHours: 'Hide opening hours',
    allHours: 'All opening hours',
    openInMaps: 'Open in Google Maps',
    website: 'Website',
    outOf5: 'out of 5',
    prices: ['Free', 'Inexpensive', 'Moderate', 'Expensive', 'Very expensive'],
  },
};

const he: Translation<typeof en> = {
  title: 'מסלול',
  subtitleMap: 'איפה כל דבר נמצא. אפשר לבחור יום ולראות את העצירות שלו לפי הסדר.',
  subtitleBoard: 'כל יום מסודר לפי השעה. אפשר לגרור פעילות ליום אחר, ולסדר מחדש פעילויות בלי שעה.',
  unplanned: 'בלי יום',
  noDayYet: 'עדיין בלי יום',
  dayN: (n: number) => `יום ${n}`,
  moveFailed: 'לא הצלחנו להעביר את הפעילות. היא חזרה למקומה.',
  proposeIdea: 'הצעת רעיון',
  addActivity: 'הוספת פעילות',
  loadFailed: 'לא הצלחנו לטעון את המסלול.',
  noDays: 'עדיין אין ימים',
  noDaysBody:
    'לטיול הזה אין תאריכים, אז אין מה לסדר לפי ימים. עדיין אפשר להציע רעיונות ולהצביע עליהם.',
  goToProposals: 'מעבר להצעות',
  view: 'תצוגת המסלול',
  board: 'לוח',
  map: 'מפה',
  bookings: (n: number) => (n === 1 ? 'הזמנה אחת' : `${n} הזמנות`),
  activities: (n: number) => (n === 1 ? 'פעילות אחת' : `${n} פעילויות`),
  moveToAnother: 'העברה ליום אחר',
  moveToPlaceholder: 'בחירת יום',
  today: 'היום',
  todaySuffix: ', היום',
  nothingPlanned: 'עדיין לא תוכנן כלום',
  nothingPlannedBody: 'אפשר להוסיף פעילות, או להציע רעיון שהקבוצה תצביע עליו.',
  skipToDay: (day: string) => `דילוג אל ${day}`,
  moreIssues: (n: number) => `ועוד ${n}`,
  doneEarlier: (n: number) => (n === 1 ? 'אחת הסתיימה קודם' : `${n} הסתיימו קודם`),
  orPropose: 'או להציע רעיון לקבוצה',
  pickFromIdeas: 'בחירה מהרעיונות של הקבוצה',
  dropHere: 'משחררים כאן',
  dragToMove: (title: string) => `גרירה להעברת ${title}`,
  doneSr: 'הסתיים: ',
  nowSr: 'מתקיים עכשיו: ',
  nextSr: 'הבא: ',
  now: 'עכשיו',
  next: 'הבא',
  anyTime: 'בכל שעה',
  parts: { MORNING: 'בוקר', AFTERNOON: 'אחר הצהריים', EVENING: 'ערב' },
  partEnds: { MORNING: '12:00', AFTERNOON: '18:00', EVENING: 'חצות' },
  untilEnd: (end: string) => `עד ${end}`,
  placeDetails: 'פרטי המקום',
  placeDetailsFor: (title: string) => `: פרטי המקום של ${title}`,
  perPerson: (amount: string) => `${amount} לאדם`,
  free: 'חינם',
  addedBy: (name: string) => `נוסף ע״י ${name}`,
  booked: 'הוזמן',
  bookingSr: (label: string) => `הזמנה מסוג ${label}: `,
  timeMissing: 'לא נקבעה שעה',
  drag: {
    instructions:
      'כדי להעביר פעילות ליום אחר: מקש רווח מרים אותה, חץ ימינה או שמאלה מחליף יום, ורווח שוב משחרר או Escape מבטל. בתוך יום השעה קובעת את הסדר, ופעילויות בלי שעה אפשר לסדר מחדש.',
    activity: 'פעילות',
    noDay: 'בלי יום',
    position: (day: string, i: number, n: number) => `${day}, מקום ${i} מתוך ${n}`,
    pickedUp: (title: string, position: string) => `${title} הורמה. ${position}.`,
    over: (title: string, day: string) => `${title} מעל ${day}.`,
    notOver: (title: string) => `${title} כבר לא מעל יום.`,
    dropped: (title: string, day: string) => `${title} שוחררה ב${day}.`,
    droppedNowhere: (title: string) => `${title} שוחררה.`,
    cancelled: (title: string, day: string) => `בוטל. ${title} חזרה ל${day}.`,
  },
  strips: {
    stay: 'לינה: ',
    car: 'רכב שכור: ',
    checkIn: (time: string, title: string) => `צ׳ק-אין${time ? ` ${time}` : ''} · ${title}`,
    checkOut: (time: string, title: string) => `צ׳ק-אאוט${time ? ` ${time}` : ''} · ${title}`,
    night: (n: number, of: number, title: string) => `לילה ${n} מתוך ${of} · ${title}`,
    carDay: (n: number, of: number, title: string, returns: string | null) =>
      `יום ${n} מתוך ${of} · ${title}${returns ? ` · החזרה ${returns}` : ''}`,
    pickUp: 'איסוף',
    return: 'החזרה',
  },
  ribbon: {
    label: 'ימי הטיול',
    bookings: (n: number) => (n === 1 ? 'הזמנה אחת' : `${n} הזמנות`),
    activities: (n: number) => (n === 1 ? 'פעילות אחת' : `${n} פעילויות`),
    onScreen: ', מוצג',
    nothingPlanned: 'לא תוכנן כלום',
    noDay: 'בלי יום',
  },
  form: {
    addTitle: 'הוספת פעילות',
    editTitle: 'עריכת פעילות',
    what: 'מה',
    whatPlaceholder: 'למשל Time Out Market, או יום אריזות',
    day: 'יום',
    today: (date: string) => `היום · ${date}`,
    noDay: 'עדיין בלי יום',
    time: 'שעה',
    takes: 'משך',
    lengthNotSet: 'לא נקבע',
    costPp: (symbol: string) => `עלות לאדם (${symbol})`,
    location: 'מיקום',
    locationPlaceholder: 'שכונה או כתובת',
    notes: 'הערות',
    notesPlaceholder: 'מה להביא, מי הזמין, איפה נפגשים',
    link: 'קישור',
    linkPlaceholder: 'כרטיסים, תפריט או אתר',
    addDetails: 'הוספת הערות או קישור',
    adding: 'מוסיפים…',
    add: 'הוספה למסלול',
    save: 'שמירת השינויים',
    needsTitle: 'צריך לכתוב מה הפעילות.',
    badCost: 'מזינים את העלות כמספר, למשל 12 או 12.50.',
    badLink: 'מזינים כתובת אתר, למשל example.com/tickets.',
    bookedFixed: 'היום והשעה מגיעים מההזמנה. משנים אותם שם.',
    added: (day: string) => `נוסף: ${day}.`,
    addedOver: (day: string) => `נוסף: ${day}, עם מה שהסתיים קודם.`,
    saved: 'השינויים נשמרו.',
    savedOver: 'השינויים נשמרו. התוכנית נמצאת עכשיו עם מה שהסתיים קודם.',
    saveFailed: 'לא הצלחנו לשמור את השינויים. אפשר לנסות שוב.',
  },
  joining: {
    title: 'מי מצטרפים',
    in: 'אצטרף',
    out: 'לא אצטרף',
    joining: 'מצטרפים',
    notJoining: 'לא מצטרפים',
    noAnswer: 'עדיין לא ענו',
    titleOver: 'מי הצטרפו',
    joined: 'הצטרפו',
    didntJoin: 'לא הצטרפו',
    neverSaid: 'לא ענו',
    you: 'אני',
    youreOut: 'לא אצטרף',
    nowWithoutYou: (title: string, until: string | null) =>
      `עכשיו, בלעדיי${until ? ` עד ${until}` : ''}: ${title}`,
    clear: 'ביטול התשובה שלי',
    nothingElse: 'אין לי עוד תוכניות היום.',
    ask: 'מי מצטרפים?',
    askYou: 'אצטרף?',
    joiningSr: (names: string) => `מצטרפים: ${names}`,
    failed: 'התשובה לא נשמרה. אפשר לנסות שוב.',
    mine: 'התוכניות שלי',
    hidden: (n: number) => (n === 1 ? 'אחת מוסתרת: לא אצטרף' : `${n} מוסתרות: לא אצטרף`),
    show: 'הצגה',
    leftOut: (title: string) => `${title} לא מופיע בתוכניות שלי.`,
  },
  backups: {
    title: 'חלופות',
    hint: 'מה עושים באותה שעה אם התוכנית לא מתאפשרת.',
    forEveryone: 'ההחלפה משנה את התוכנית לכולם, ושואלת שוב מי בא.',
    count: (n) => (n === 1 ? 'חלופה אחת' : `${n} חלופות`),
    named: (title) => `חלופה: ${title}`,
    nth: (i, n) => (n === 1 ? 'חלופה' : `חלופה ${i} מתוך ${n}`),
    plan: (n) => `התוכנית · ${n === 1 ? 'חלופה אחת' : `${n} חלופות`}`,
    showsPlan: (title) => `התוכנית: ${title}`,
    nextOne: 'לחלופה הבאה',
    backToPlan: 'חזרה לתוכנית',
    previousFor: (title) => `האפשרות הקודמת במקום ${title}`,
    nextFor: (title) => `האפשרות הבאה במקום ${title}`,
    instead: 'להחליף לזה',
    switching: 'מחליפים…',
    bookingStays: (plan) => `ההחלפה לא מבטלת את ההזמנה של ${plan}.`,
    stillBooked: (title) => `ההזמנה של ${title} עדיין בתוקף`,
    taken: (plan, when) => `כבר מתוכנן בערך אז: ${plan}, ${when}.`,
    takenFull: (plan, max) => `כבר מתוכנן בערך אז: ${plan}, ויש לזה כבר ${max} חלופות.`,
    asBackup: 'להוסיף כחלופה',
    forTitle: (title) => `: ${title}`,
    inCaseOf: (plan) => `חלופה, למקרה שלא יתאפשר: ${plan}.`,
    add: 'הוספת חלופה',
    addSubmit: 'הוספת החלופה',
    editTitle: 'עריכת חלופה',
    sameTime: (plan, when) => `באותו זמן כמו ${plan}: ${when}.`,
    full: (max) => `יש כבר ${max} חלופות, המספר הגדול ביותר לתוכנית אחת.`,
    switched: (title, group, booked) =>
      `${title}: זו התוכנית עכשיו${group ? ', לכולם' : ''}.${
        booked ? ` ההזמנה של ${booked} לא בוטלה.` : ''
      }`,
    undoSwitch: 'החזרה',
    switchFailed: 'לא הצלחנו להחליף את התוכנית. אפשר לנסות שוב.',
    added: (title) => `${title}: נוספה כחלופה.`,
    addFailed: 'לא הצלחנו להוסיף את החלופה. אפשר לנסות שוב.',
    removedWith: (title, n) =>
      `${title} הוסרה, יחד עם ${n === 1 ? 'החלופה שלה' : `${n} החלופות שלה`}.`,
    pickTitle: 'בחירת חלופה',
    pickHint: 'היא עוברת מההצעות לתוכנית הזו, ולא צריך להצביע עליה.',
    noIdeas: 'אין כרגע הצעות פתוחות',
    noIdeasBody: 'הצעות שהקבוצה עוד מצביעה עליהן מופיעות כאן.',
    ideasFailed: 'לא הצלחנו לטעון את ההצעות.',
    suggest: 'רעיונות מה-AI',
    suggesting: (plan) => `מחפשים מה לעשות במקום ${plan}…`,
    insteadOf: (plan, when) => (when ? `${when}, במקום ${plan}` : `במקום ${plan}`),
    safeToClose: 'אפשר לסגור. נודיע לכם כשהרעיונות יהיו כאן.',
    ready: (n, plan) =>
      n === 1
        ? `רעיון אחד לחלופה ${prefixed('ל', plan)}.`
        : `${n} רעיונות לחלופות ${prefixed('ל', plan)}.`,
    notReady: (plan, more) =>
      more
        ? `לא הצלחנו לקבל עוד רעיונות ${prefixed('ל', plan)}.`
        : `עדיין אין רעיונות לחלופות ${prefixed('ל', plan)}.`,
    seeIdeas: () => 'הצגה',
    seeWhy: 'למה?',
    byAi: 'ה-AI מציע מה לעשות בזמן הזה, ואתם בוחרים.',
    indoors: (weather) => `${weather}, אז ה-AI מחפש במקומות מקורים.`,
    questionsLeft: (n) =>
      n === 0
        ? 'לא נשארו היום שאלות ל-AI. אפשר לנסות שוב מחר, או לכתוב בעצמכם.'
        : n === 1
          ? 'נשארה היום שאלה אחת ל-AI, לכאן ולשאלות על הטיול.'
          : `נשארו היום ${n} שאלות ל-AI, לכאן ולשאלות על הטיול.`,
    writeOwn: 'כתיבה בעצמי',
    arrived: (n, more) =>
      n === 1 ? `רעיון ${more ? 'נוסף ' : ''}אחד.` : `${n} רעיונות${more ? ' נוספים' : ''}.`,
    suggestHint: (room, hours, noPlace) =>
      `רעיונות של AI. אפשר לבחור ${room === 1 ? 'אחד' : `עד ${room}`}. כדאי לבדוק מחירים${
        hours ? ', ושעות פתיחה בחגים,' : ''
      } לפני שיוצאים.${noPlace ? ' כשאין מקום מסוים, אפשר לבחור אחד אחרי ההוספה.' : ''}`,
    feelLike: 'מה מתחשק לכם?',
    feelLikeHint: 'אפשר לבחור כמה שרוצים, או כלום בשביל כל דבר שמתאים.',
    kinds: {
      FOOD: 'אוכל ושתייה',
      CULTURE: 'מוזיאונים ותרבות',
      SHOWS: 'מוזיקה ומופעים',
      NATURE: 'טבע ואוויר פתוח',
      SHOPPING: 'חנויות ושווקים',
      ACTIVE: 'משהו פעיל',
      RELAX: 'משהו רגוע',
      KIDS: 'מתאים לילדים',
    },
    note: 'עוד משהו? (לא חובה)',
    noteHint: 'למשל, נוח עם עגלה.',
    suggestSubmit: 'קבלת רעיונות',
    replaces: 'רעיונות חדשים יחליפו את אלה שלא סימנתם.',
    failedFor: (why) => `בחיפוש החדש: ${why}`,
    lookingFor: (what, indoors) =>
      `מחפשים: ${what ?? 'כל דבר שמתאים'}${indoors ? ', תחת קורת גג בגלל מזג האוויר' : ''}`,
    changeWishes: 'שינוי',
    changeWishesOf: ' של מה שמחפשים',
    changeSearch: 'שינוי החיפוש',
    backToIdeas: 'חזרה לרעיונות',
    openAt: (hour) => `פתוח ${hour ? `בשעה ${hour}` : 'אז'} לפי Google Maps`,
    hoursUnknown: 'נמצא ב-Google Maps, השעות לא ידועות',
    notChecked: 'לא הצלחנו לבדוק ב-Google Maps',
    area: 'אין מקום מסוים',
    choosePlace: 'בחירת מקום',
    metresAway: (n) => `בערך ${n} מ׳ מהתוכנית`,
    kmAway: (n) => `בערך ${n} ק״מ מהתוכנית`,
    lookUp: 'חיפוש במפה',
    aiIdea: 'רעיון של AI',
    aiIdeaOpen: 'רעיון של AI, השעות נבדקו',
    aiCheck: 'ה-AI הציע את זה. כדאי לבדוק שהמקום פתוח בשעה הזו. עריכה מסירה את ההערה.',
    aiCheckOpen:
      'ה-AI הציע את זה. לפי Google Maps המקום היה פתוח בשעה הזו כשהוא נוסף. עריכה מסירה את ההערה.',
    about: (length) => `בערך ${length}`,
    suggestMore: 'רעיונות נוספים',
    addChosen: (n) =>
      n === 0 ? 'הוספת חלופות' : n === 1 ? 'הוספת חלופה אחת' : `הוספת ${n} חלופות`,
    noMoreRoom: (max) => `אין מקום לעוד: לתוכנית יכולות להיות עד ${max} חלופות.`,
    addedFor: (n, plan) =>
      `${n === 1 ? 'נוספה חלופה אחת' : `נוספו ${n} חלופות`} ${prefixed('ל', plan)}.`,
    takenBack: (n) => `${n === 1 ? 'החלופה הוסרה' : 'החלופות הוסרו'}. הרעיונות של ה-AI עדיין שם.`,
    suggestFailed: 'לא הצלחנו לקבל רעיונות. אפשר לנסות שוב.',
  },
  sheet: {
    when: 'מתי',
    takes: 'משך',
    where: 'איפה',
    cost: 'עלות',
    notes: 'הערות',
    link: 'קישור',
    addedBy: 'נוסף ע״י',
    booking: 'הזמנה',
    openBooking: 'פתיחת ההזמנה',
    edit: 'עריכה',
    remove: 'הסרה',
    removed: (title: string) => `${title} הוסר מהמסלול.`,
    removeFailed: 'ההסרה לא הצליחה. אפשר לנסות שוב.',
    restored: (title: string) => `${title} חזר למסלול.`,
    restoreFailed: 'לא הצלחנו להחזיר. אפשר לנסות שוב.',
    undo: 'ביטול',
    moved: (title: string, day: string) => `${title} עבר: ${day}.`,
    movedUnplanned: (title: string) => `${title} עבר לבלי יום.`,
    directionsFor: (title: string) => ` אל ${title}`,
    opensNewTab: ' (נפתח בכרטיסייה חדשה)',
  },
  plan: {
    paces: {
      RELAXED: { label: 'רגוע', detail: 'עד 3 עצירות, מ-10:00, כ-6 שעות בחוץ' },
      BALANCED: { label: 'מאוזן', detail: 'עד 5 עצירות, מ-09:30, כ-9 שעות בחוץ' },
      PACKED: { label: 'עמוס', detail: 'עד 7 עצירות, מ-08:30, כ-11 שעות בחוץ' },
    },
    getAround: { WALK_TRANSIT: 'הליכה ותחבורה ציבורית', DRIVE: 'נהיגה' },
    pace: (label: string) => `קצב ${label}`,
    duration: (h: number, m: number) =>
      h ? (m ? `${h} שע׳ ${m} דק׳` : h === 1 ? 'שעה' : `${h} שע׳`) : `${m} דק׳`,
    modes: { WALK: 'הליכה', TRANSIT: 'בתחבורה ציבורית', DRIVE: 'נסיעה' },
    leg: (duration: string, mode: string, estimated: boolean) =>
      `${estimated ? 'בערך ' : ''}${duration} ${mode}`,
    travel: (duration: string) => `${duration} בדרכים`,
    from: (time: string) => `מ-${time}`,
    dayCheck: (day: string, notes: string, summary: string) =>
      `תוכנית היום ל${day}: ${notes ? `${notes}. ` : ''}${summary}`,
  },
  settings: {
    button: (full: string, canEdit: boolean) =>
      `תכנון הימים: ${full}. ${canEdit ? 'לשנות' : 'לראות'} איך הימים מתוכננים`,
    saveFailed: 'לא הצלחנו לשמור את הגדרות התכנון.',
    title: 'תכנון הימים',
    intro: 'בדיקות היום ו״סידור היום״ פועלים לפי ההגדרות האלה בכל הטיול.',
    pace: 'קצב',
    gettingAround: 'התניידות',
    save: 'שמירה',
    readOnly: 'רק עורכים ובעלים יכולים לשנות את אלה.',
  },
  route: {
    day: 'הוראות הגעה לכל היום',
    rest: 'הוראות הגעה להמשך היום',
    back: (stay: string) => `הוראות הגעה אל ${stay}`,
    whereYouStay: 'מקום הלינה',
    ends: (from: string | null, to: string | null, back: boolean): string =>
      from
        ? `${prefixed('מ', from)}${back ? ' ובחזרה' : to ? `, מסתיים ${prefixed('ב', to)}` : ''}`
        : to
          ? `מסתיים ${prefixed('ב', to)}`
          : '',
    fromHere: (to: string | null): string => (to ? `מכאן, מסתיים ${prefixed('ב', to)}` : 'מכאן'),
    stops: (n: number) => (n === 1 ? 'עצירה אחת' : `${n}\u00a0עצירות`),
    short: 'הוראות הגעה',
    shortRest: 'המשך היום',
    byCar: 'ברכב או במונית',
    onFoot: 'ברגל',
    leavesOut: (n: number) => (n === 1 ? 'בלי עצירה אחת' : `בלי ${n} עצירות`),
    after: (ride: string) => `אחרי ${ride}`,
    until: (ride: string) => `עד ${ride}`,
    forRide: (ride: string) => `לקראת ${ride}`,
    between: (rides: string) => `בלי הנסיעה עצמה: ${rides}`,
    noPlace: (which: string | number): string =>
      typeof which === 'string' ? `בלי ${which} (אין מקום)` : `בלי ${which} שאין להן מקום`,
    alone: (which: string | number): string =>
      typeof which === 'string'
        ? `בלי ${which} (עצירה אחת היא לא מסלול)`
        : `בלי ${which} עצירות בודדות`,
    notJoining: (which: string | number): string =>
      typeof which === 'string' ? `בלי ${which} (לא אצטרף)` : `בלי ${which} שלא אצטרף אליהן`,
    part: (n: number) => `חלק ${n}`,
    partEnds: (from: string | null, to: string, isStop: boolean): string =>
      isStop
        ? from
          ? `${prefixed('מ', from)}, עצירה אחרונה: ${to}`
          : `עצירה אחרונה: ${to}`
        : from
          ? `${prefixed('מ', from)}, מסתיים ${prefixed('ב', to)}`
          : `מסתיים ${prefixed('ב', to)}`,
    partBack: (stay: string) => `חזרה אל ${stay}`,
    partTo: (place: string) => `אל ${place}`,
    opensNewTab: ' (פותח את Google Maps בכרטיסייה חדשה)',
    opens: 'פותח את Google Maps',
    openFailed: 'לא הצלחנו לפתוח את Google Maps.',
    byTransit:
      'לאוטובוס או לרכבת, אפשר להשתמש בשורת נסיעה למטה שיש בה הוראות הגעה: ב-Google Maps אי אפשר לתכנן תחבורה ציבורית לכמה עצירות.',
    byTransitPlans: 'לאוטובוס או לרכבת, אפשר לפתוח תוכנית וללחוץ בה על הוראות הגעה.',
  },
  dayPlan: {
    arranged: (day: string) => `${day} סודר.`,
    arrangeFailed: 'לא הצלחנו לסדר את היום. שום דבר לא השתנה.',
    restored: (day: string) => `${day} חזר לסדר הקודם.`,
    restoreFailed: 'לא הצלחנו להחזיר את הסדר הקודם. אפשר לנסות שוב.',
    forEveryone: 'זה משנה את היום לכל מי שבטיול.',
    was: (time: string) => `קודם ${time}`,
    needsPlaces: 'כדי לראות זמני נסיעה ולסדר את היום, מוסיפים מקומות לתוכניות.',
    cantArrange: 'כדי לסדר את היום צריך שתי תוכניות עם מקום, שלא הוזמנו ולא נקבעו לחלק של היום.',
    title: (day: string) => `תוכנית היום · ${day}`,
    freeFrom: (time: string) => ` · פנוי מ-${time}`,
    freeUntil: (time: string) => ` · פנוי עד ${time}`,
    inTimeOrder: (day: string) => `${day} לפי סדר השעות`,
    backToStay: (leg: string) => `${leg} חזרה למקום הלינה`,
    toNextStay: (leg: string) => `${leg} למקום הלינה הבא`,
    betterFailed: 'לא הצלחנו למצוא סדר טוב יותר. אפשר לנסות שוב.',
    working: 'מחשבים…',
    arrange: 'סידור היום',
    arrangeWhy: 'מציע סדר לפי המסלול. שום דבר לא משתנה עד שבוחרים בו.',
    travelEstimated: 'זמני הנסיעה מוערכים לפי מרחק. ',
    travelGoogle: 'זמני הנסיעה ושעות הפתיחה מ-Google, נכון לעכשיו. ',
    typicalNote: 'משכים שמסומנים ״רגיל״ הם המקובלים לסוג המקום.',
    typicalLength: (duration: string) => `בערך ${duration} (רגיל)`,
    noLength: 'המשך לא נקבע',
    fromWhereYouStay: ' ממקום הלינה',
    fromStop: (title: string) => ` ${prefixed('מ', title)}`,
    booked: 'הוזמן',
    withCar: ' · רכב שכור',
    previousDay: 'היום הקודם',
    nextDay: 'היום הבא',
    bookedFixed: ' · הוזמן, שעה קבועה',
    anyTime: ' · בכל שעה',
    fitsAround: (time: string) => `מתאים בסביבות ${time}`,
    edit: 'עריכה',
    changeTime: 'שינוי השעה',
    seeBackups: (first: string, n: number) => (n === 1 ? `חלופה: ${first}` : `ל-${n} החלופות`),
    editFor: (title: string) => ` של ${title}`,
    done: 'סיום',
    suggested: 'סדר מוצע',
    fromStay: ' ממקום הלינה',
    stillToCheck: (list: string) => `עדיין לבדוק אחרי זה: ${list}.`,
    applying: 'מחילים…',
    useOrder: 'לסדר ככה',
    keepOrder: 'להשאיר את הסדר שלי',
    bookedTimeFixed: 'הוזמן, שעה קבועה',
  },
  mapView: {
    staying: 'איפה לנים',
    stopA11y: (mark: string) => `תחנה ${mark}: `,
    ideasNoDay: 'רעיונות בלי יום',
    show: 'מה להציג במפה',
    allDays: 'כל הימים',
    todaySuffix: ' · היום',
    platesAll: 'בתוויות: יום · עצירה. ‎3·2 היא העצירה השנייה ביום 3.',
    platesDay: 'התוויות ממספרות את עצירות היום לפי סדר השעות.',
    empty: 'עדיין אין כלום במפה',
    emptyBody: 'אפשר להוסיף פעילות או להציע רעיון ולבחור לו מקום אמיתי, והוא יופיע כאן.',
    places: 'המקומות במפה',
    booked: (code: string) => `הוזמן · ${code}`,
    offMap: (n: number) =>
      n === 1
        ? 'לפעילות אחת עדיין אין מקום, ולכן היא לא במפה. פותחים אותה ובוחרים מקום בעריכה.'
        : `ל-${n} פעילויות עדיין אין מקום, ולכן הן לא במפה. פותחים פעילות ובוחרים מקום בעריכה.`,
    failed: 'המפה לא נטענה. הרשימה עדיין מציגה את כל המקומות.',
  },
  app: {
    dayLabel: (n: number, date: string) => `יום ${n} · ${date}`,
    noDaysYet: 'עדיין אין ימים',
    addPlan: 'הוספת תוכנית',
    editPlan: 'עריכת תוכנית',
    showAs: 'הצגת היום כ',
    day: 'יום',
    placesFailed: 'לא הצלחנו לטעון את המקומות של היום הזה.',
    planFailed: 'לא הצלחנו לטעון את התוכנית של היום הזה.',
    nothingForDay: 'עדיין לא תוכנן כלום ליום הזה.',
    addAPlan: 'הוספת תוכנית',
    dayPlan: 'תוכנית היום',
    checkFailed: 'לא הצלחנו לבדוק את תוכנית היום.',
    dayGone: 'היום הזה כבר לא בטיול. אולי שינו את התאריכים.',
    unplannedCount: (n: number) => `בלי יום · ${n}`,
    unplannedBody: 'תוכניות בלי יום. שום דבר כאן לא הולך לאיבוד.',
    sayWhat: 'צריך לכתוב מה התוכנית.',
    whatPlaceholder: 'ארוחת ערב ב-Time Out Market',
    mapEmpty:
      'עדיין אין כלום במפה ליום הזה. אפשר להוסיף תוכנית או להציע רעיון עם מקום אמיתי, והוא יופיע כאן.',
    noPlaceDay: 'לשום דבר ביום הזה עדיין אין מקום.',
    placeDetailsFor: (title: string) => `פרטי המקום של ${title}`,
    openInMapsFor: (title: string) => `פתיחת ${title} ב-Google Maps`,
    offMap: (n: number) =>
      n === 1
        ? 'לתוכנית אחת עדיין אין מקום, ולכן היא לא במפה. פותחים אותה ובוחרים מקום בעריכה.'
        : `ל-${n} תוכניות עדיין אין מקום, ולכן הן לא במפה. פותחים תוכנית ובוחרים מקום בעריכה.`,
    suggestionsDown: 'אין הצעות כרגע. אפשר להקליד את המקום.',
    searching: 'מחפשים…',
    noMatches: 'אין התאמות. כל מקום מתאים, פשוט מקלידים אותו.',
    rated: (rating: string, count: string | null) =>
      `דירוג ${rating} מתוך 5${count ? ` של ${count} אנשים` : ''}`,
  },
  place: {
    fromGoogle: 'הפרטים מ-Google, נכון לעכשיו.',
    loadFailed: 'לא הצלחנו לטעון את פרטי המקום כרגע.',
    photoOf: (name: string) => `תמונה של ${name}`,
    openNow: 'פתוח עכשיו',
    closedNow: 'סגור עכשיו',
    hideHours: 'הסתרת שעות הפתיחה',
    allHours: 'כל שעות הפתיחה',
    openInMaps: 'פתיחה ב-Google Maps',
    website: 'אתר',
    outOf5: 'מתוך 5',
    prices: ['חינם', 'זול', 'בינוני', 'יקר', 'יקר מאוד'],
  },
};

export default { en, he };
