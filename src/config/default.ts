export const MAX_NUM_OF_OPTIONS = 10;
export const ICON_URL_48X48 = 'https://raw.githubusercontent.com/dyaskur/google-chat-poll/master/assets/logo48x48.png';
// credit: https://www.freepik.com/
export const PROHIBITED_ICON_URL = 'https://raw.githubusercontent.com/dyaskur/google-chat-poll/master/assets/prohibited.jpg';

// The remind_all task runs this long before the poll's closedTime.
export const REMIND_BEFORE_CLOSE_MS = 420000;
// How early a scheduled task may run before the poll's stored closedTime and still be honoured.
// A task that runs earlier than this belongs to a close schedule that has since been moved later.
export const TASK_EARLY_TOLERANCE_MS = 60000;
