// Map in order of use, with the oldest entry dropped when it fills.
export class Recent extends Map {
  #limit;

  constructor(limit) {
    super();
    this.#limit = limit;
  }

  get(key) {
    const value = super.get(key);
    if (super.delete(key)) super.set(key, value);
    return value;
  }

  set(key, value) {
    super.delete(key);
    super.set(key, value);
    if (this.size > this.#limit) super.delete(this.keys().next().value);
    return this;
  }
}
