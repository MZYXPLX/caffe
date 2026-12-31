/**
 * The server lets somebody report, block, hide and change a review only so often in 24 hours, and answers `day` past that
 * (CF122). Trying again at once does not help, so the screen says when it does.
 */
export const ENOUGH_FOR_TODAY = 'That is enough for today. You can go on tomorrow.';
