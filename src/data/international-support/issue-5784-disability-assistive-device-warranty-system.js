import { createElement as h, useMemo, useState } from 'react';

export const AUTHORITIES_5784 = [
  {
    "level": "Local / Field",
    "body": "Ward / Block / Nodal Field Office",
    "role": "Initial notice display, site verification, intake acknowledgement, and frontline support."
  },
  {
    "level": "District",
    "body": "District Collector / Competent Authority",
    "role": "Formal review, inter-department coordination, SLA enforcement, and official records."
  },
  {
    "level": "State",
    "body": "State Line Department / Appellate Authority",
    "role": "State circulars, statutory appeals, budget disclosures, and escalation oversight."
  },
  {
    "level": "National",
    "body": "Department of Empowerment of Persons with Disabilities (DEPwD)",
    "role": "National policy guidance, statutory standards, and canonical portal reference."
  }
];

export const CHECKLIST_GROUPS_5784 = [
  {
    "heading": "Official rule & jurisdiction verification",
    "items": [
      "Verify the official notice number, issuing department, jurisdiction, and effective/deadline dates.",
      "Check whether the matter falls under municipal, district, state, or central authority.",
      "Distinguish official statutory requirements from general informational guidance."
    ]
  },
  {
    "heading": "Evidence & documentation packet",
    "items": [
      "Record date, location (general only), reference IDs, and objective factual observations.",
      "Keep copies of acknowledgements, receipts, inspection memos, and published circulars.",
      "Exclude sensitive personal identifiers (Aadhaar, passwords, OTPs, bank account numbers)."
    ]
  },
  {
    "heading": "Escalation & follow-up readiness",
    "items": [
      "Track response timelines against published service standards or statutory windows.",
      "Escalate in order through the authority matrix and save every reference number.",
      "Cross-check status updates directly on the linked official portals."
    ]
  }
];

export const FRESHNESS_STATUSES_5784 = ['active', 'stale', 'conflicting', 'expired', 'unverified'];

export function buildPreparationSummary_5784(values, checkedItems = {}) {
  const fields = journey.workflow.fields || [];
  const lines = [
    'DISTRICT DISABILITY ASSISTIVE DEVICE REPAIR WARRANTY AND REPLACEMENT COORDINATION SYSTEM',
    'Issue: #5784 | Prepared for personal organisation only',
    '',
    'CASE DETAILS',
    ...fields.map((field) => '- ' + field.label + ': ' + (String(values[field.id] || '').trim() || 'Not provided')),
    '',
    'AUTHORITY & ESCALATION PATHWAY',
    ...AUTHORITIES_5784.map((entry) => '- [' + entry.level + '] ' + entry.body + ': ' + entry.role),
    '',
    'CHECKLIST STATUS',
  ];

  CHECKLIST_GROUPS_5784.forEach((group) => {
    lines.push('[' + group.heading + ']');
    group.items.forEach((text, index) => {
      const key = group.heading + ':' + index;
      lines.push((checkedItems[key] ? '- [x] ' : '- [ ] ') + text);
    });
  });

  lines.push(
    '',
    'DISCLAIMER',
    'Verify all rules, deadlines, and eligibility directly on official government/regulator portals.',
    'Do not include passwords, OTPs, Aadhaar, passport numbers, or bank account credentials.'
  );
  return lines.join('\n');
}

export function validateWorkflowValues_5784(values) {
  const fields = journey.workflow.fields || [];
  return fields
    .filter((field) => field.required && !String(values[field.id] || '').trim())
    .map((field) => field.label);
}

const journey = {
  issue: 5784,
  id: 'disability-assistive-device-warranty-system',
  title: 'District Disability Assistive Device Repair Warranty and Replacement Coordination System',
  category: 'Accessibility & Welfare',
  summary: 'Interactive checklist, authority matrix, and session-only case preparation workspace for District Disability Assistive Device Repair Warranty and Replacement Coordination System.',
  lastVerified: '2026-12-25',
  status: 'active',
  tasks: CHECKLIST_GROUPS_5784.flatMap((group) => group.items).slice(0, 8),
  caution: 'Official requirements vary by jurisdiction and change over time. Verify current rules on official portals. No approval, eligibility, or legal outcome is guaranteed.',
  authorities: AUTHORITIES_5784,
  checklistGroups: CHECKLIST_GROUPS_5784,
  resources: [
    {"name":"Department of Empowerment of Persons with Disabilities (DEPwD)","jurisdiction":"India (Central)","url":"https://disabilityaffairs.gov.in/"},
    {"name":"Unique Disability ID (UDID) Portal","jurisdiction":"India (Central)","url":"https://www.swavlambancard.gov.in/"}
  ],
  workflow: {
    title: 'District Disability Assistive Device Repair Warranty and Replacement Coordination System planner',
    description: 'Complete the non-sensitive fields and track checklist progress to generate a printable preparation record.',
    fields: [
    {
        "id": "jurisdiction",
        "label": "State / District / Local Body (general)",
        "type": "text",
        "required": true
    },
    {
        "id": "referenceId",
        "label": "Notice / Complaint / Case reference (optional)",
        "type": "text",
        "required": false
    },
    {
        "id": "stage",
        "label": "Current stage",
        "type": "select",
        "options": [
            "Initial verification",
            "Evidence preparation",
            "Submitted / awaiting response",
            "Delayed / escalated",
            "Review / appeal"
        ],
        "required": true
    },
    {
        "id": "authorityLevel",
        "label": "Authority contacted",
        "type": "select",
        "options": [
            "None yet",
            "Local / Field Office",
            "District Authority",
            "State Department",
            "National Portal / Regulator"
        ],
        "required": false
    },
    {
        "id": "summaryNotes",
        "label": "Non-sensitive factual summary",
        "type": "textarea",
        "required": false
    }
],
    documents: CHECKLIST_GROUPS_5784.flatMap((group) => group.items).slice(0, 6),
    actions: [
      'Confirm current deadlines and statutory rules on the linked official portals.',
      'Escalate in order through the authority matrix and save acknowledgement references.',
      'Never enter passwords, OTPs, Aadhaar, passport numbers, or bank details here.'
    ]
  },

  tool: function Issue5784WorkspaceTool() {
    const [values, setValues] = useState({});
    const [checkedItems, setCheckedItems] = useState({});
    const [generated, setGenerated] = useState('');
    const [statusMessage, setStatusMessage] = useState('');
    const [activeLevel, setActiveLevel] = useState('All');

    const wfFields = journey.workflow.fields || [];
    const totalItems = useMemo(
      () => CHECKLIST_GROUPS_5784.reduce((sum, group) => sum + group.items.length, 0),
      []
    );
    const completedItems = useMemo(
      () => Object.values(checkedItems).filter(Boolean).length,
      [checkedItems]
    );
    const visibleAuthorities = useMemo(
      () => (activeLevel === 'All' ? AUTHORITIES_5784 : AUTHORITIES_5784.filter((entry) => entry.level === activeLevel)),
      [activeLevel]
    );

    const setValue = (id, value) => {
      setValues((current) => ({ ...current, [id]: value }));
      setStatusMessage('');
      setGenerated('');
    };

    const toggleCheck = (key) => {
      setCheckedItems((current) => ({ ...current, [key]: !current[key] }));
    };

    const handleSubmit = (event) => {
      event.preventDefault();
      const missing = validateWorkflowValues_5784(values);
      if (missing.length) {
        setStatusMessage('Please complete required fields: ' + missing.join(', '));
        return;
      }
      setGenerated(buildPreparationSummary_5784(values, checkedItems));
      setStatusMessage('Preparation plan generated with ' + completedItems + ' of ' + totalItems + ' checklist items completed.');
    };

    const handleReset = () => {
      setValues({});
      setCheckedItems({});
      setGenerated('');
      setStatusMessage('All fields and checklist selections have been reset.');
    };

    const handleCopy = async () => {
      if (!generated) return;
      try {
        await navigator.clipboard.writeText(generated);
        setStatusMessage('Preparation plan copied to clipboard.');
      } catch {
        setStatusMessage('Clipboard unavailable. Please select and copy the generated plan manually.');
      }
    };

    return h('section', { className: 'ish-dedicated-tool', 'aria-label': journey.workflow.title },
      h('h3', null, journey.workflow.title),
      h('p', null, journey.workflow.description),

      h('div', { className: 'ish-tool-section', 'aria-label': 'Authority filter' },
        h('h4', null, 'Official authority & escalation matrix'),
        h('div', { className: 'ish-tool-actions' },
          ...['All', ...AUTHORITIES_5784.map((entry) => entry.level)].map((level) =>
            h('button', {
              key: level,
              type: 'button',
              'aria-pressed': activeLevel === level,
              onClick: () => setActiveLevel(level)
            }, level)
          )
        ),
        h('ul', null,
          ...visibleAuthorities.map((entry) =>
            h('li', { key: entry.level + '-' + entry.body },
              h('strong', null, entry.level + ' — ' + entry.body + ': '),
              entry.role
            )
          )
        )
      ),

      h('div', { className: 'ish-tool-section', 'aria-label': 'Interactive checklist' },
        h('h4', null, 'Preparation checklist (' + completedItems + '/' + totalItems + ' completed)'),
        ...CHECKLIST_GROUPS_5784.map((group) =>
          h('fieldset', { key: group.heading },
            h('legend', null, group.heading),
            ...group.items.map((text, index) => {
              const key = group.heading + ':' + index;
              return h('label', { key, className: 'ish-tool-field' },
                h('input', {
                  type: 'checkbox',
                  checked: Boolean(checkedItems[key]),
                  onChange: () => toggleCheck(key)
                }),
                h('span', null, text)
              );
            })
          )
        )
      ),

      h('form', { onSubmit: handleSubmit },
        ...wfFields.map((field) => h('label', { className: 'ish-tool-field', key: field.id },
          h('span', null, field.label + (field.required ? ' *' : '')),
          field.type === 'select'
            ? h('select', { value: values[field.id] || '', onChange: (e) => setValue(field.id, e.target.value), required: Boolean(field.required) },
                h('option', { value: '' }, 'Choose an option'),
                ...(field.options || []).map((option) => h('option', { key: option, value: option }, option)))
            : field.type === 'textarea'
              ? h('textarea', { rows: 3, value: values[field.id] || '', onChange: (e) => setValue(field.id, e.target.value), placeholder: 'Non-sensitive details only' })
              : h('input', { type: 'text', value: values[field.id] || '', onChange: (e) => setValue(field.id, e.target.value), required: Boolean(field.required), placeholder: 'Non-sensitive details only' })
        )),
        h('div', { className: 'ish-tool-actions' },
          h('button', { type: 'submit' }, 'Generate preparation plan'),
          h('button', { type: 'button', onClick: handleReset }, 'Reset all'),
          h('button', { type: 'button', onClick: () => window.print(), disabled: !generated }, 'Print plan')
        )
      ),

      statusMessage ? h('p', { className: 'ish-tool-status', role: 'status' }, statusMessage) : null,
      generated ? h('div', { className: 'ish-tool-result' },
        h('h4', null, 'Generated preparation record'),
        h('pre', null, generated),
        h('button', { type: 'button', onClick: handleCopy }, 'Copy plan')
      ) : null,
      h('p', { className: 'ish-tool-privacy' }, 'Values stay in the current browser session only. Do not enter Aadhaar, passport numbers, OTPs, passwords, or bank account credentials.')
    );
  }
};

export default journey;
