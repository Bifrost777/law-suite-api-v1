/**
 * Create case history entry (internal use)
 */
export const createCaseHistory = async (tx, data) => {
  return tx.caseHistory.create({
    data: {
      caseId: data.caseId,
      action: data.action,
      changedById: data.changedById,
      fieldName: data.fieldName || null,
      oldValue: data.oldValue ?? null,
      newValue: data.newValue ?? null,
      remarks: data.remarks || null,
    },
  });
};

const normalizeHistoryValue = (value) => {
  if (value instanceof Date) return value.toISOString();
  return value;
};
/**
 * Auto-create history entries for case field changes
 */
export const createCaseFieldHistories = async (
  tx,
  caseId,
  userId,
  oldCase,
  newData,
  remarks = null,
) => {
  const fieldMap = {
    title: "Title",
    description: "Description",
    caseType: "Case Type",
    caseCategory: "Case Category",
    priority: "Priority",
    status: "Status",
    courtName: "Court Name",
    courtNumber: "Court Number",
    judgeName: "Judge Name",
    filingDate: "Filing Date",
    nextHearingDate: "Next Hearing Date",
    closedDate: "Closed Date",
    remarks: "Remarks",
    caseValue: "Case Value",
    oppositePartyName: "Opposite Party Name",
    oppositePartyAdvocate: "Opposite Party Advocate",
    clientId: "Client",
    assignedTo: "Assigned To",
  };

  for (const [field, label] of Object.entries(fieldMap)) {
    const oldVal = oldCase[field];
    const newVal = newData[field];

    const normalizedOld = normalizeHistoryValue(oldVal);
    const normalizedNew = normalizeHistoryValue(newVal);

    if (normalizedOld === normalizedNew) continue;
    if (normalizedOld === undefined && normalizedNew === undefined) continue;
    if (normalizedOld === null && normalizedNew === null) continue;

    await createCaseHistory(tx, {
      caseId,
      action: "field-update",
      changedById: userId,
      fieldName: label,
      oldValue: normalizedOld,
      newValue: normalizedNew,
      remarks,
    });
  }

  if (newData.member_ids !== undefined) {
    const oldMemberIds = (oldCase.members || []).map((m) => m.userId);
    const newMemberIds = Array.isArray(newData.member_ids)
      ? newData.member_ids
      : [];

    if (JSON.stringify(oldMemberIds) !== JSON.stringify(newMemberIds)) {
      await createCaseHistory(tx, {
        caseId,
        action: "members-update",
        changedById: userId,
        fieldName: "Case Members",
        oldValue: oldMemberIds,
        newValue: newMemberIds,
        remarks: "Case team members updated",
      });
    }
  }
};
