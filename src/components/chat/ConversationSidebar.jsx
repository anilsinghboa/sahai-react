import React, { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import {
  getLeadByConversation,
  listAgents,
  getAssignmentHistory,
  updateConversationCustomFields,
  updateCustomerOptIn,
  listOrgTags,
  listNurturingSequences,
  assignNurturingToLead,
  unassignNurturingFromLead,
  triggerNurturingForLead,
  scheduleFollowUp,
  cancelFollowUp,
  triggerFollowUp,
} from '../../services/chatApi';
import NurturingProgress from './NurturingProgress';
import BookingPanel from './BookingPanel';

// PropTypes for documentation (optional)
import PropTypes from 'prop-types';

const ConversationSidebar = ({
  conversation,
  notes,
  tags,
  readOnly = false,
  onAddNote,
  onAttachTag,
  onDetachTag,
  onCreateOrgTag,
  onAssignAgent,
  onUnassignAgent,
  onToggleMode,
  onRefresh,
}) => {
  // ----- State -----
  const [newNote, setNewNote] = useState('');
  const [newTagName, setNewTagName] = useState('');
  const [orgTags, setOrgTags] = useState([]);
  const [agents, setAgents] = useState([]);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assignmentHistory, setAssignmentHistory] = useState([]);
  const [customFields, setCustomFields] = useState(conversation?.custom_fields || {});
  const [optIn, setOptIn] = useState(conversation?.customer_opt_in || false);
  const [customFieldDefs, setCustomFieldDefs] = useState([]);
  const [lead, setLead] = useState(null);
  const [leadSchema, setLeadSchema] = useState(null);
  const [leadStatus, setLeadStatus] = useState('');
  const [loadingLead, setLoadingLead] = useState(false);
  const [nurturingSequences, setNurturingSequences] = useState([]);
  const [assigningNurturing, setAssigningNurturing] = useState(false);
  const [schedulingFollowUp, setSchedulingFollowUp] = useState(false);
  const [followUpTime, setFollowUpTime] = useState('');

  // Collapsible sections – all collapsed by default
  const [expandedSections, setExpandedSections] = useState({});

  const convId = conversation?.id;
  const currentReplyMode = conversation?.reply_mode || 'human';

  // Refs
  const nurturingSelectRef = useRef(null);

  // ----- Fetch lead data -----
  useEffect(() => {
    if (!convId) {
      setLead(null);
      setLeadSchema(null);
      setLeadStatus('');
      return;
    }
    let cancelled = false;
    setLoadingLead(true);
    (async () => {
      try {
        const res = await getLeadByConversation(convId);
        if (cancelled) return;
        setLead(res.data);
        setLeadSchema(res.data.schema || null);
        setLeadStatus(res.data.status || 'new');
      } catch (err) {
        if (err?.response?.status === 404) {
          setLead(null);
          setLeadSchema(null);
          setLeadStatus('');
        } else {
          console.error('Failed to load lead for conversation', err);
        }
      } finally {
        if (!cancelled) setLoadingLead(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [convId]);

  // ----- Fetch custom field definitions -----
  useEffect(() => {
    if (!convId) return;
    const fetchDefs = async () => {
      try {
        const res = await api.get('/api/conversations/custom-fields-definitions');
        setCustomFieldDefs(res.data);
      } catch (err) {
        console.error('Failed to fetch custom field definitions', err);
      }
    };
    fetchDefs();
  }, [convId]);

  // ----- Fetch nurturing sequences -----
  useEffect(() => {
    if (!convId) return;
    (async () => {
      try {
        const res = await listNurturingSequences();
        setNurturingSequences(res.data || []);
      } catch (err) {
        setNurturingSequences([]);
      }
    })();
  }, [convId]);

  // ----- Fetch agents, tags, assignment history -----
  useEffect(() => {
    if (!convId) return;
    let cancelled = false;
    setLoadingMeta(true);
    (async () => {
      try {
        const [tagsRes, agentsRes, historyRes] = await Promise.all([
          listOrgTags().catch(() => ({ data: [] })),
          listAgents().catch(() => ({ data: [] })),
          getAssignmentHistory(convId).catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        setOrgTags(Array.isArray(tagsRes.data) ? tagsRes.data : []);
        setAgents(Array.isArray(agentsRes.data) ? agentsRes.data : []);
        setAssignmentHistory(historyRes.data || []);
      } catch (err) {
        console.error('Error loading sidebar data', err);
        setAgents([]);
        setAssignmentHistory([]);
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [convId]);

  // ----- Reset local state when conversation changes -----
  useEffect(() => {
    if (convId) {
      setNewNote('');
      setNewTagName('');
      setSelectedAgentId('');
      setCustomFields(conversation?.custom_fields || {});
      setOptIn(conversation?.customer_opt_in || false);
    }
  }, [convId, conversation]);

  // ----- Helpers -----
  const attachedIds = new Set((tags || []).map((t) => t.id));
  const availableOrgTags = orgTags.filter((t) => !attachedIds.has(t.id));

  const toggleSection = (sectionKey) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  const isExpanded = (sectionKey) => !!expandedSections[sectionKey];

  // ----- Handlers -----
  const handleAddNote = async () => {
    if (!convId || !newNote.trim() || readOnly) return;
    setSaving(true);
    try {
      await onAddNote(convId, newNote);
      setNewNote('');
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Add note failed', err);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAndAttach = async () => {
    if (!convId || !newTagName.trim() || readOnly) return;
    setSaving(true);
    try {
      const created = await onCreateOrgTag(newTagName.trim(), '#4F46E5');
      if (created?.id) {
        await onAttachTag(convId, created.id);
        setNewTagName('');
        const res = await listOrgTags();
        setOrgTags(Array.isArray(res.data) ? res.data : []);
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      console.error('Create and attach tag failed', err);
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async () => {
    if (!convId || !selectedAgentId || readOnly) return;
    setSaving(true);
    try {
      await onAssignAgent(convId, selectedAgentId);
      setSelectedAgentId('');
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Assign failed', err);
    } finally {
      setSaving(false);
    }
  };

  const handleUnassign = async () => {
    if (!convId || readOnly) return;
    setSaving(true);
    try {
      await onUnassignAgent(convId);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Unassign failed', err);
    } finally {
      setSaving(false);
    }
  };

  const handleModeChange = async (mode) => {
    if (!convId || readOnly) return;
    try {
      await onToggleMode(convId, mode);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Mode change failed', err);
    }
  };

  const handleCustomFieldChange = async (fieldName, value) => {
    const newFields = { ...customFields, [fieldName]: value };
    setCustomFields(newFields);
    try {
      await updateConversationCustomFields(convId, newFields);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Update custom fields failed', err);
    }
  };

  const handleOptInToggle = async () => {
    const newValue = !optIn;
    setOptIn(newValue);
    try {
      await updateCustomerOptIn(conversation?.customer_id, newValue);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Update opt-in failed', err);
    }
  };

  const handleLeadStatusChange = async (newStatus) => {
    if (!lead) return;
    setLeadStatus(newStatus);
    try {
      await api.patch(`/api/leads/${lead.id}`, { status: newStatus });
      setLead((prev) => (prev ? { ...prev, status: newStatus } : prev));
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error('Failed to update lead status', err);
      alert('Lead status update failed');
    }
  };

  const renderCustomFieldInput = (def) => {
    const value = customFields[def.field_name] || '';
    const onChange = (val) => handleCustomFieldChange(def.field_name, val);

    switch (def.field_type) {
      case 'text':
        return (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
            placeholder={def.field_label}
          />
        );
      case 'number':
        return (
          <input
            type="number"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
          />
        );
      case 'date':
        return (
          <input
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
          />
        );
      case 'select':
        return (
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition bg-white"
          >
            <option value="">Select</option>
            {(def.field_options || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );
      default:
        return null;
    }
  };

  // ----- Render -----
  if (!conversation) {
    return (
      <div className="w-80 bg-white border-l border-gray-200 p-6 flex items-center justify-center text-gray-400 h-full">
        <div className="text-center">
          <svg className="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          <p className="text-sm font-medium">Select a conversation</p>
          <p className="text-xs text-gray-400 mt-1">Details will appear here</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-80 bg-white border-l border-gray-200 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
        <h3 className="font-semibold text-gray-800 text-sm flex items-center gap-2">
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
          Conversation details
        </h3>
        <button
          onClick={onRefresh}
          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition"
          title="Refresh"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
        {/* ===== SECTION: Assigned Agent ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('agent')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              Assigned agent
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('agent') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('agent') && (
            <div className="pb-3 px-1">
              {loadingMeta ? (
                <div className="text-sm text-gray-400 py-2">Loading...</div>
              ) : (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-semibold text-sm flex-shrink-0">
                      {conversation.assigned_agent_name?.[0] || '?'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {conversation.assigned_agent_name || (conversation.assigned_agent_id ? `ID: ${conversation.assigned_agent_id}` : 'Unassigned')}
                      </p>
                      <p className="text-xs text-gray-400 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block"></span>
                        {conversation.assigned_agent_id ? 'Active' : 'Awaiting assignment'}
                      </p>
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="mt-3 space-y-2">
                      <select
                        value={selectedAgentId}
                        onChange={(e) => setSelectedAgentId(e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition bg-white"
                      >
                        <option value="">Select agent…</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name || a.email} ({a.role})
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <button
                          onClick={handleAssign}
                          disabled={!selectedAgentId || saving}
                          className="flex-1 bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50 hover:bg-emerald-700 transition"
                        >
                          Assign
                        </button>
                        <button
                          onClick={handleUnassign}
                          disabled={!conversation.assigned_agent_id || saving}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50 transition"
                        >
                          Unassign
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ===== SECTION: Lead ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('lead')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Lead
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('lead') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('lead') && (
            <div className="pb-3 px-1">
              {loadingLead ? (
                <div className="text-sm text-gray-400 py-2">Loading lead...</div>
              ) : lead ? (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 space-y-3">
                  {/* Lead Header */}
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{lead.customer_name || lead.customer_phone}</p>
                      <p className="text-xs text-gray-400">Lead score: {lead.lead_score ?? 0}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-600">{lead.lead_score ?? 0}</span>
                      <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${Math.min(Math.max(lead.lead_score || 0, 0), 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Meta Grid */}
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-gray-400">Urgency</p>
                      <p className="font-medium text-gray-800 capitalize">{lead.urgency || 'medium'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-gray-400">Intent</p>
                      <p className="font-medium text-gray-800">{lead.intent || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-gray-400">Sentiment</p>
                      <p className="font-medium text-gray-800 capitalize">{lead.sentiment || 'neutral'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-gray-400">Stage</p>
                      <p className="font-medium text-gray-800 capitalize">{lead.lead_stage || 'new'}</p>
                    </div>
                  </div>

                  {/* Dynamic Fields */}
                  {(leadSchema?.schema_fields || Object.keys(lead.data || {})).length > 0 && (
                    <div className="border-t border-gray-200 pt-2 space-y-1">
                      {(leadSchema?.schema_fields || Object.keys(lead.data || {})).map((field) => {
                        const name = field.field_name || field.name || field;
                        const label = field.label || (typeof field === 'string' ? field : name);
                        return (
                          <div key={name} className="flex justify-between text-sm">
                            <span className="text-gray-400 text-xs uppercase tracking-wider">{label}</span>
                            <span className="font-medium text-gray-800">{lead.data?.[name] ?? '-'}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Lead Actions */}
                  <div className="border-t border-gray-200 pt-3 space-y-2.5">
                    {/* Status */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 w-14 flex-shrink-0">Status</span>
                      <select
                        value={leadStatus || 'new'}
                        onChange={(e) => handleLeadStatusChange(e.target.value)}
                        className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition bg-white"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="converted">Converted</option>
                        <option value="lost">Lost</option>
                      </select>
                    </div>

                    {/* Nurturing */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 w-14 flex-shrink-0">Nurture</span>
                      {lead.active_nurturing_sequence_id ? (
                        <>
                          <span className="text-xs text-gray-600 flex-1 min-w-[80px] truncate">
                            {nurturingSequences.find((s) => s.id === lead.active_nurturing_sequence_id)?.name ||
                              lead.active_nurturing_sequence_id}
                          </span>
                          <button
                            onClick={async () => {
                              setAssigningNurturing(true);
                              try {
                                await unassignNurturingFromLead(lead.id);
                                setLead((prev) =>
                                  prev ? { ...prev, active_nurturing_sequence_id: null, last_nurturing_step: 0 } : prev
                                );
                                if (onRefresh) onRefresh();
                              } catch (err) {
                                console.error(err);
                              }
                              setAssigningNurturing(false);
                            }}
                            className="text-xs px-2.5 py-1 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 transition"
                          >
                            Unassign
                          </button>
                          <button
                            onClick={async () => {
                              try {
                                await triggerNurturingForLead(lead.id);
                                if (onRefresh) onRefresh();
                              } catch (err) {
                                console.error(err);
                              }
                            }}
                            className="text-xs px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
                          >
                            Trigger
                          </button>
                        </>
                      ) : (
                        <>
                          <select
                            ref={nurturingSelectRef}
                            className="flex-1 min-w-[100px] border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition bg-white"
                          >
                            <option value="">Assign sequence…</option>
                            {nurturingSequences.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={async () => {
                              const seqId = nurturingSelectRef.current?.value;
                              if (!seqId) return alert('Choose a sequence');
                              setAssigningNurturing(true);
                              try {
                                await assignNurturingToLead(lead.id, seqId);
                                setLead((prev) =>
                                  prev ? { ...prev, active_nurturing_sequence_id: seqId, last_nurturing_step: 0 } : prev
                                );
                                if (onRefresh) onRefresh();
                              } catch (err) {
                                console.error(err);
                              }
                              setAssigningNurturing(false);
                            }}
                            className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
                          >
                            Assign
                          </button>
                        </>
                      )}
                    </div>

                    {/* Follow-up */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 w-14 flex-shrink-0">Follow-up</span>
                      <input
                        type="datetime-local"
                        value={followUpTime}
                        onChange={(e) => setFollowUpTime(e.target.value)}
                        className="flex-1 min-w-[120px] border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
                      />
                      <button
                        onClick={async () => {
                          if (!followUpTime || !lead) return alert('Choose a time');
                          setSchedulingFollowUp(true);
                          try {
                            const iso = new Date(followUpTime).toISOString();
                            await scheduleFollowUp(lead.id, iso);
                            setLead((prev) => (prev ? { ...prev, follow_up_scheduled_at: iso } : prev));
                            if (onRefresh) onRefresh();
                          } catch (err) {
                            console.error(err);
                            alert('Failed');
                          }
                          setSchedulingFollowUp(false);
                        }}
                        className="text-xs px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
                      >
                        Schedule
                      </button>
                      <button
                        onClick={async () => {
                          if (!lead) return;
                          try {
                            await cancelFollowUp(lead.id);
                            setLead((prev) => (prev ? { ...prev, follow_up_scheduled_at: null } : prev));
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                        className="text-xs px-2.5 py-1 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 transition"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={async () => {
                          if (!lead) return;
                          try {
                            await triggerFollowUp(lead.id);
                            if (onRefresh) onRefresh();
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                        className="text-xs px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
                      >
                        Send now
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-400 py-2">No lead extracted for this conversation yet.</div>
              )}
            </div>
          )}
        </div>

        {/* ===== SECTION: Reply Mode ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('replyMode')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
              </svg>
              Reply mode
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('replyMode') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('replyMode') && (
            <div className="pb-3 px-1">
              <div className="flex flex-wrap gap-1.5">
                {['ai', 'human', 'rule', 'bot'].map((mode) => (
                  <button
                    key={mode}
                    onClick={() => handleModeChange(mode)}
                    disabled={readOnly}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize border transition ${
                      currentReplyMode === mode
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    } disabled:opacity-50`}
                  >
                    {mode === 'bot' ? '🤖 Bot' : mode}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                {currentReplyMode === 'ai' && 'Legacy AI / orchestrated replies'}
                {currentReplyMode === 'human' && 'No automatic replies – agent handles all messages'}
                {currentReplyMode === 'rule' && 'Hardcoded industry‑specific rule engine'}
                {currentReplyMode === 'bot' && 'JSON‑driven generic bot (requires active config)'}
              </p>
            </div>
          )}
        </div>

        {/* ===== SECTION: Rule Engine State (conditional) ===== */}
        {conversation.reply_mode === 'rule' && conversation.rule_state && (
          <div className="border-b border-gray-100 last:border-0 pb-1">
            <div
              className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
              onClick={() => toggleSection('ruleState')}
            >
              <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Rule engine state
              </span>
              <svg
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('ruleState') ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>

            {isExpanded('ruleState') && (
              <div className="pb-3 px-1">
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Stage</span>
                    <span className="font-medium text-gray-800">{conversation.rule_state.stage || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Awaiting field</span>
                    <span className="font-medium text-gray-800">{conversation.rule_state.awaiting_field || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Confirmation pending</span>
                    <span className="font-medium text-gray-800">{conversation.rule_state.confirmation_pending ? 'Yes' : 'No'}</span>
                  </div>
                  <div className="pt-2 border-t border-gray-200">
                    <span className="text-gray-400 text-xs">Completed fields</span>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {conversation.rule_state.completed_fields &&
                      Object.keys(conversation.rule_state.completed_fields).length > 0 ? (
                        Object.keys(conversation.rule_state.completed_fields).map((field) => (
                          <span key={field} className="bg-emerald-100 text-emerald-700 px-2.5 py-0.5 rounded-full text-xs">
                            {field}
                          </span>
                        ))
                      ) : (
                        <span className="text-gray-400 text-xs">None</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===== SECTION: Tags ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('tags')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
              </svg>
              Tags
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('tags') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('tags') && (
            <div className="pb-3 px-1">
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(!tags || tags.length === 0) && <span className="text-sm text-gray-400">No tags</span>}
                {(tags || []).map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white"
                    style={{ backgroundColor: tag.color || '#4F46E5' }}
                  >
                    {tag.name}
                    {!readOnly && (
                      <button
                        onClick={() => onDetachTag(convId, tag.id)}
                        className="ml-0.5 rounded-full bg-white/20 px-1.5 hover:bg-white/30 transition text-sm leading-none"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {!readOnly && (
                <div className="space-y-2">
                  {availableOrgTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {availableOrgTags.map((tag) => (
                        <button
                          key={tag.id}
                          onClick={() => onAttachTag(convId, tag.id)}
                          className="rounded-full border border-gray-200 px-2.5 py-1 text-xs hover:bg-gray-50 transition"
                        >
                          + {tag.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      placeholder="New tag name"
                      className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
                    />
                    <button
                      onClick={handleCreateAndAttach}
                      disabled={!newTagName.trim() || saving}
                      className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50 hover:bg-indigo-700 transition"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ===== SECTION: Notes ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('notes')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              Notes
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('notes') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('notes') && (
            <div className="pb-3 px-1">
              <div className="max-h-40 overflow-y-auto space-y-1.5 mb-3">
                {(!notes || notes.length === 0) && <div className="text-sm text-gray-400 py-1">No notes yet.</div>}
                {(notes || []).map((n) => (
                  <div key={n.id} className="bg-white rounded-lg p-3 border border-gray-100">
                    <p className="text-sm text-gray-800">{n.note}</p>
                    <p className="text-xs text-gray-400 mt-1">{n.created_at ? new Date(n.created_at).toLocaleString() : ''}</p>
                  </div>
                ))}
              </div>

              {!readOnly && (
                <div className="space-y-2">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    rows={2}
                    placeholder="Add an internal note…"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition resize-none"
                  />
                  <button
                    onClick={handleAddNote}
                    disabled={!newNote.trim() || saving}
                    className="bg-gray-800 text-white px-4 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50 hover:bg-gray-900 transition"
                  >
                    Save note
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ===== SECTION: Assignment History ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('history')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Assignment history
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('history') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('history') && (
            <div className="pb-3 px-1">
              <div className="max-h-28 overflow-y-auto space-y-0.5 text-xs text-gray-500">
                {assignmentHistory.length === 0 && <p className="text-gray-400">No history</p>}
                {assignmentHistory.map((h) => (
                  <p key={h.id} className="py-0.5">
                    {h.assigned_to ? `Assigned to ${h.assigned_to}` : 'Unassigned'} by {h.assigned_by} •{' '}
                    {new Date(h.assigned_at).toLocaleString()}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ===== SECTION: Custom Fields ===== */}
        {customFieldDefs.length > 0 && (
          <div className="border-b border-gray-100 last:border-0 pb-1">
            <div
              className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
              onClick={() => toggleSection('customFields')}
            >
              <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Custom fields
              </span>
              <svg
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('customFields') ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>

            {isExpanded('customFields') && (
              <div className="pb-3 px-1 space-y-3">
                {customFieldDefs.map((def) => (
                  <div key={def.id}>
                    <label className="text-[10px] uppercase tracking-wider text-gray-400 block mb-1">{def.field_label}</label>
                    {renderCustomFieldInput(def)}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===== SECTION: Opt-in ===== */}
        <div className="border-b border-gray-100 last:border-0 pb-1">
          <div
            className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
            onClick={() => toggleSection('optIn')}
          >
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Opt-in
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('optIn') ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isExpanded('optIn') && (
            <div className="pb-3 px-1">
              <button
                onClick={handleOptInToggle}
                className={`flex items-center gap-3 px-4 py-2 rounded-xl text-sm font-medium transition ${
                  optIn ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
                }`}
              >
                <span className={`w-9 h-5 rounded-full flex items-center transition ${optIn ? 'bg-emerald-500' : 'bg-gray-300'}`}>
                  <span
                    className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${
                      optIn ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                {optIn ? 'Opted In' : 'Opted Out'}
              </button>
            </div>
          )}
        </div>

        {/* ===== SECTION: Nurturing Progress ===== */}
        {lead && lead.id && (
          <div className="border-b border-gray-100 last:border-0 pb-1">
            <div
              className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
              onClick={() => toggleSection('nurturingProgress')}
            >
              <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                Nurturing progress
              </span>
              <svg
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('nurturingProgress') ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>

            {isExpanded('nurturingProgress') && (
              <div className="pb-3 px-1">
                <NurturingProgress leadId={lead.id} />
              </div>
            )}
          </div>
        )}

        {/* ===== SECTION: Booking ===== */}
        {lead && lead.id && (
          <div className="border-b border-gray-100 last:border-0 pb-1">
            <div
              className="flex items-center justify-between py-2.5 px-1.5 rounded-lg hover:bg-gray-50 cursor-pointer transition"
              onClick={() => toggleSection('booking')}
            >
              <span className="text-xs font-semibold text-gray-700 flex items-center gap-2.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Booking
              </span>
              <svg
                className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded('booking') ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>

            {isExpanded('booking') && (
              <div className="pb-3 px-1">
                <BookingPanel leadId={lead.id} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// Optional: PropTypes for development
ConversationSidebar.propTypes = {
  conversation: PropTypes.object,
  notes: PropTypes.array,
  tags: PropTypes.array,
  readOnly: PropTypes.bool,
  onAddNote: PropTypes.func.isRequired,
  onAttachTag: PropTypes.func.isRequired,
  onDetachTag: PropTypes.func.isRequired,
  onCreateOrgTag: PropTypes.func.isRequired,
  onAssignAgent: PropTypes.func.isRequired,
  onUnassignAgent: PropTypes.func.isRequired,
  onToggleMode: PropTypes.func.isRequired,
  onRefresh: PropTypes.func.isRequired,
};

export default ConversationSidebar;