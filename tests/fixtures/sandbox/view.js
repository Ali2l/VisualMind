vx.view({
  init() { return 0; },
  render(state, api) {
    return api.h('button', { key: 'count', class: 'counter', on: { click: 'increment' }, data: 1 }, state);
  },
  on: {
    increment(state, event, api) {
      api.select('missing');
      api.select('item');
      return state + event.data;
    }
  }
});
