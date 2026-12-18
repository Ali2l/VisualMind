export class VxError extends Error {
  constructor(code, message, { path, hint } = {}) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.path = path;
    this.hint = hint;
  }
}

export class UsageError extends VxError {
  constructor(message, hint = 'Check the command options and their values.') {
    super('E_USAGE', message, { hint });
  }
}
