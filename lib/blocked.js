// An employee throws this when it cannot do the task. The reason goes to the Sheet and the board.
export class Blocked extends Error {
  constructor(reason, need) { super(`${reason} What is needed: ${need}`); }
}
