/** Read-only projection: notes remain on their original instance step. */
export function previousNoteReader(rows: any[]) {
  const byInstance = new Map<string, any[]>();
  for (const row of rows) {
    const list = byInstance.get(row.instanceId) || [];
    list.push(row); byInstance.set(row.instanceId, list);
  }
  return (current: any) => {
    const notes: any[] = [], seen = new Set<string>();
    const prior = (byInstance.get(current.instanceId) || []).filter(row => Number(row.sequenceOrder) < Number(current.sequenceOrder)).sort((a,b) => Number(a.sequenceOrder)-Number(b.sequenceOrder));
    for (const row of prior) {
      let data: any;
      try { data = typeof row.inputData === "string" ? JSON.parse(row.inputData) : row.inputData || {}; } catch { continue; }
      const entries = Array.isArray(data.notes) && data.notes.length ? data.notes : data.comments ? [{text: data.comments}] : [];
      entries.forEach((note: any, index: number) => {
        if (typeof note.text !== "string" || !note.text.trim()) return;
        const sourceStepId = row.instanceStepId || row.stepId;
        const key = `${sourceStepId}:${note.id || index}`;
        if (seen.has(key)) return;
        seen.add(key);
        notes.push({id: key, text: note.text, authorName: note.authorName || row.completedByName || "", createdAt: note.createdAt || null, sourceStepId, stepName: row.stepName, sequenceOrder: row.sequenceOrder});
      });
    }
    return notes;
  };
}
