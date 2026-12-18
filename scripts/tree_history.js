// Short-lived viewer history. Only IDs, controls and positions are retained.
function treeHistory(read, frame, restore, back, forward) {
  const entries = [];
  let cursor = -1, restoring = false, editing = false;
  const buttons = () => {
    back.disabled = restoring || cursor <= 0;
    forward.disabled = restoring || cursor >= entries.length - 1;
  };
  function remember() {
    if (!restoring && cursor >= 0) entries[cursor].frame = frame();
  }
  function save(typing = false) {
    if (restoring) return;
    const state = read();
    const key = JSON.stringify(state);
    if (entries[cursor]?.key === key) return;
    const replace = typing && editing;
    editing = typing;
    if (!replace) cursor++;
    entries.splice(cursor, entries.length - cursor, {key, state});
    if (entries.length > 60) {
      entries.shift();
      cursor--;
    }
    buttons();
  }
  async function move(step) {
    const entry = entries[cursor + step];
    if (restoring || !entry) return;
    remember();
    editing = false;
    restoring = true;
    buttons();
    try {
      await restore(entry.state, entry.frame);
      cursor += step;
    } finally {
      restoring = false;
      buttons();
    }
  }
  back.onclick = () => move(-1);
  forward.onclick = () => move(1);
  buttons();
  return {remember, save, finishTyping() { editing = false; }};
}
