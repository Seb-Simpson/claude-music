/**
 * The one place the puzzle module imports the human-style reasoner from, so swapping
 * implementations is a one-line change. (Currently the stand-in; deduce.ts at integration.)
 */
export {explainWrongGuess, neededFacts, nextHint, solveSteps} from './standins';
