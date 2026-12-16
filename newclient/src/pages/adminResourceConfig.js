// src/pages/adminResourceConfig.js
// Declarative configuration for all Admin CRUD resources matching server/routes/admin.js

const VERIFICATION_FIELDS = [
  {
    name: 'verificationStatus',
    label: 'Verification Status',
    type: 'select',
    defaultValue: 'UNVERIFIED',
    options: ['UNVERIFIED', 'IN_REVIEW', 'VERIFIED', 'DISPUTED'],
  },
  { name: 'verificationNotes', label: 'Verification Notes', type: 'textarea' },
  { name: 'ingestionSource', label: 'Ingestion Source (e.g. manual, whisper_gemini, nre)', type: 'text' },
  { name: 'aiGenerated', label: 'AI Assisted / Generated', type: 'checkbox', defaultValue: false },
];

export const ADMIN_RESOURCES = {
  individuals: {
    key: 'individuals',
    title: 'Individuals (Wrongfully Convicted)',
    singular: 'Individual',
    endpoint: '/admin/individuals',
    verifiable: true,
    searchable: true,
    columns: [
      { key: 'name', label: 'Name', render: (r) => [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' ') },
      { key: 'status', label: 'Status', render: (r) => r.status || '—' },
      { key: 'claimStrength', label: 'Claim Strength', render: (r) => r.claimStrength || 'UNASSESSED' },
      { key: 'location', label: 'Location', render: (r) => [r.caseLocationCity, r.caseLocationState].filter(Boolean).join(', ') || '—' },
      { key: 'years', label: 'Convicted / Exonerated', render: (r) => `${r.convictionYear || '?'} / ${r.exonerationOrReleaseYear || '?'}` },
      {
        key: 'visibility',
        label: 'Visibility',
        render: (r) => (r.isPublished === false ? (r.nreOnly ? 'Unpublished (NRE-only)' : 'Unpublished') : 'Published'),
      },
    ],
    fields: [
      { name: 'firstName', label: 'First Name', type: 'text', required: true },
      { name: 'middleName', label: 'Middle Name', type: 'text' },
      { name: 'lastName', label: 'Last Name', type: 'text', required: true },
      { name: 'suffix', label: 'Suffix', type: 'text' },
      { name: 'nickname', label: 'Nickname', type: 'text' },
      { name: 'disambiguationTag', label: 'Disambiguation Tag', type: 'text' },
      { name: 'canonicalKey', label: 'Canonical Key (optional unique slug)', type: 'text' },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: [
          'EXONERATED',
          'RELEASED_ALFORD_PLEA',
          'RELEASED_CLEMENCY',
          'RELEASED_TIME_SERVED',
          'CONVICTION_OVERTURNED',
          'EXECUTED',
          'CONVICTED',
          'OTHER',
          'UNKNOWN',
        ],
      },
      {
        name: 'claimStrength',
        label: 'Innocence Claim Strength',
        type: 'select',
        defaultValue: 'UNASSESSED',
        options: [
          'FORMALLY_EXONERATED',
          'OFFICIAL_RELIEF_NO_EXONERATION',
          'STRONG_NEW_EVIDENCE',
          'CREDIBLE_CLAIM',
          'UNASSESSED',
        ],
      },
      { name: 'crimeCategoryId', label: 'Crime Category', type: 'lookup', lookupKey: 'crimecategories', optionLabel: (o) => o.crime_name },
      { name: 'crimeDate', label: 'Crime Date', type: 'date' },
      { name: 'convictionYear', label: 'Conviction Year', type: 'number' },
      { name: 'exonerationOrReleaseYear', label: 'Exoneration / Release Year', type: 'number' },
      { name: 'timeServed', label: 'Time Served', type: 'text' },
      { name: 'sentence', label: 'Sentence', type: 'text' },
      { name: 'caseLocationCity', label: 'City', type: 'text' },
      { name: 'caseLocationCounty', label: 'County', type: 'text' },
      { name: 'caseLocationState', label: 'State', type: 'text' },
      { name: 'caseLocationCountry', label: 'Country', type: 'text', defaultValue: 'USA' },
      { name: 'narrativeSummary', label: 'Narrative Summary', type: 'textarea' },
      { name: 'contributingFactorIds', label: 'Contributing Factors', type: 'multiselect', lookupKey: 'contributingfactors', optionLabel: (o) => o.name },
      { name: 'organizationIds', label: 'Organizations Involved', type: 'multiselect', lookupKey: 'organizations', optionLabel: (o) => o.name },
      { name: 'groupIds', label: 'Individual Groups', type: 'multiselect', lookupKey: 'individualgroups', optionLabel: (o) => o.name },
      { name: 'isPublished', label: 'Published (Public Profile Visible)', type: 'checkbox', defaultValue: true },
      { name: 'nreOnly', label: 'NRE-Only Source Flag (Unpublished until non-NRE source added)', type: 'checkbox', defaultValue: false },
      ...VERIFICATION_FIELDS,
    ],
  },

  mediaworks: {
    key: 'mediaworks',
    title: 'Media Works (Books, Films, Series, Papers)',
    singular: 'Media Work',
    endpoint: '/admin/mediaworks',
    verifiable: true,
    searchable: true,
    columns: [
      { key: 'title', label: 'Title', render: (r) => r.title },
      { key: 'workType', label: 'Type', render: (r) => r.workType },
      { key: 'creatorName', label: 'Creator', render: (r) => r.creatorName || '—' },
      { key: 'year', label: 'Year', render: (r) => r.publicationOrReleaseYear || '—' },
      {
        key: 'items',
        label: 'Cases / Episodes',
        render: (r) =>
          ['BOOK', 'FILM', 'DOCUMENTARY'].includes(r.workType)
            ? `${r.individualIds?.length || 0} case(s)`
            : `${r._count?.items ?? 0} ep(s)`,
      },
    ],
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'subtitle', label: 'Subtitle (Books)', type: 'text' },
      {
        name: 'workType',
        label: 'Work Type',
        type: 'select',
        required: true,
        defaultValue: 'BOOK',
        options: [
          'BOOK',
          'FILM',
          'DOCUMENTARY',
          'DOCUSERIES',
          'PODCAST_SERIES',
          'TV_SERIES',
          'ACADEMIC_PAPER',
          'NEWS_ARTICLE',
          'OTHER',
          'UNKNOWN',
        ],
      },
      { name: 'creatorName', label: 'Creator / Author / Director', type: 'text' },
      { name: 'publicationOrReleaseYear', label: 'Release / Publication Year', type: 'number' },
      { name: 'publisherOrNetwork', label: 'Publisher / Network', type: 'text' },
      { name: 'focusOrTheme', label: 'Focus / Theme', type: 'textarea' },
      { name: 'summaryNotes', label: 'Summary Notes', type: 'textarea' },
      { name: 'availabilityNotes', label: 'Availability Notes', type: 'textarea' },
      { name: 'sourceUrl', label: 'Source URL', type: 'text' },
      { name: 'externalId', label: 'External ID (TMDB / ISBN)', type: 'text' },
      { name: 'imagePath', label: 'Image Path', type: 'text' },
      { name: 'sourcingCredit', label: 'Sourcing Credit', type: 'text' },
      {
        name: 'individualIds',
        label: 'Featured Individuals (Linked Cases)',
        type: 'multiselect',
        lookupKey: 'individuals',
        optionLabel: (o) => {
          const name = [o.firstName, o.lastName].filter(Boolean).join(' ') || `Individual #${o.id}`;
          const meta = [];
          if (o.caseLocationState) meta.push(o.caseLocationState);
          if (o.convictionYear || o.exonerationOrReleaseYear) {
            meta.push(`${o.convictionYear || '?'}→${o.exonerationOrReleaseYear || '?'}`);
          }
          if (o.crimeCategory?.name) meta.push(o.crimeCategory.name);
          if (o.nreOnly || o.isPublished === false) meta.push('NRE-only');
          return `#${o.id} ${name}${meta.length ? ` — ${meta.join(' · ')}` : ''}`;
        },
      },
      {
        name: 'contributingFactorIds',
        label: 'Contributing Factors',
        type: 'multiselect',
        lookupKey: 'contributingfactors',
        optionLabel: (o) => o.name,
      },
      {
        name: 'organizationIds',
        label: 'Organizations Mentioned',
        type: 'multiselect',
        lookupKey: 'organizations',
        optionLabel: (o) => o.name,
      },
      {
        name: 'involvedPersonIds',
        label: 'Other Involved Persons',
        type: 'multiselect',
        lookupKey: 'involvedpersons',
        optionLabel: (o) => `${o.firstName || ''} ${o.lastName || ''}`.trim() + (o.role ? ` (${o.role})` : ''),
      },
      ...VERIFICATION_FIELDS,
    ],
  },

  mediaitems: {
    key: 'mediaitems',
    title: 'Episodes, Chapters & Sub-Items',
    singular: 'Episode / Sub-Item',
    endpoint: '/admin/mediaitems',
    verifiable: true,
    searchable: true,
    columns: [
      { key: 'itemTitle', label: 'Item Title', render: (r) => r.itemTitle || `(Item #${r.itemNumber || r.id})` },
      { key: 'work', label: 'Parent Work', render: (r) => r.work?.title || r.workId },
      { key: 'itemMediaType', label: 'Type', render: (r) => r.itemMediaType },
      { key: 'itemNumber', label: 'Number', render: (r) => r.itemNumber || '—' },
    ],
    fields: [
      { name: 'workId', label: 'Parent Media Work', type: 'lookup', lookupKey: 'mediaworks', required: true, optionLabel: (o) => `${o.title} (${o.workType})` },
      { name: 'itemTitle', label: 'Item Title', type: 'text' },
      { name: 'itemNumber', label: 'Episode / Chapter Number', type: 'text' },
      {
        name: 'itemMediaType',
        label: 'Item Media Type',
        type: 'select',
        required: true,
        defaultValue: 'PODCAST_EPISODE',
        options: [
          'PODCAST_EPISODE',
          'TV_EPISODE',
          'BOOK_CHAPTER',
          'ARTICLE',
          'ACADEMIC_PAPER',
          'OTHER',
          'UNKNOWN',
        ],
      },
      { name: 'releaseDate', label: 'Release Date', type: 'date' },
      { name: 'durationSeconds', label: 'Duration (seconds)', type: 'number' },
      { name: 'hostOrNarrator', label: 'Host / Narrator', type: 'text' },
      { name: 'focusOrTheme', label: 'Focus / Theme', type: 'textarea' },
      { name: 'summaryNotes', label: 'Summary Notes', type: 'textarea' },
      { name: 'keyQuotes', label: 'Key Quotes', type: 'textarea' },
      { name: 'transcript', label: 'Transcript', type: 'textarea' },
      { name: 'sourceUrl', label: 'Source URL', type: 'text' },
      { name: 'canonicalKey', label: 'Canonical Key (optional unique slug)', type: 'text' },
      {
        name: 'individualIds',
        label: 'Featured Individuals',
        type: 'multiselect',
        lookupKey: 'individuals',
        optionLabel: (o) => {
          const name = [o.firstName, o.lastName].filter(Boolean).join(' ') || `Individual #${o.id}`;
          const meta = [];
          if (o.caseLocationState) meta.push(o.caseLocationState);
          if (o.convictionYear || o.exonerationOrReleaseYear) {
            meta.push(`${o.convictionYear || '?'}→${o.exonerationOrReleaseYear || '?'}`);
          }
          if (o.crimeCategory?.name) meta.push(o.crimeCategory.name);
          if (o.nreOnly || o.isPublished === false) meta.push('NRE-only');
          return `#${o.id} ${name}${meta.length ? ` — ${meta.join(' · ')}` : ''}`;
        },
      },
      { name: 'contributingFactorIds', label: 'Contributing Factors Mentioned', type: 'multiselect', lookupKey: 'contributingfactors', optionLabel: (o) => o.name },
      { name: 'organizationIds', label: 'Organizations Mentioned', type: 'multiselect', lookupKey: 'organizations', optionLabel: (o) => o.name },
      {
        name: 'involvedPersonIds',
        label: 'Other Involved Persons Mentioned',
        type: 'multiselect',
        lookupKey: 'involvedpersons',
        optionLabel: (o) => `${o.firstName || ''} ${o.lastName || ''}`.trim() + (o.role ? ` (${o.role})` : ''),
      },
      ...VERIFICATION_FIELDS,
    ],
  },

  organizations: {
    key: 'organizations',
    title: 'Organizations',
    singular: 'Organization',
    endpoint: '/admin/organizations',
    verifiable: true,
    searchable: true,
    columns: [
      { key: 'name', label: 'Name', render: (r) => r.name },
      { key: 'type', label: 'Type', render: (r) => r.type || '—' },
      { key: 'location', label: 'Location', render: (r) => [r.locationCity, r.locationState].filter(Boolean).join(', ') || '—' },
    ],
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      {
        name: 'type',
        label: 'Type',
        type: 'select',
        options: ['INNOCENCE_ORG', 'LEGAL_AID', 'LAW_FIRM', 'LAW_ENFORCEMENT', 'GOVERNMENT_AGENCY', 'SUPPORT_GROUP', 'MEDIA_ORG', 'UNIVERSITY', 'OTHER', 'UNKNOWN'],
      },
      { name: 'locationCity', label: 'City', type: 'text' },
      { name: 'locationState', label: 'State', type: 'text' },
      { name: 'locationCountry', label: 'Country', type: 'text', defaultValue: 'USA' },
      { name: 'website', label: 'Website', type: 'text' },
      { name: 'notes', label: 'Mission / Notes', type: 'textarea' },
      ...VERIFICATION_FIELDS,
    ],
  },

  involvedpersons: {
    key: 'involvedpersons',
    title: 'Involved Persons (OIPs)',
    singular: 'Involved Person',
    endpoint: '/admin/involvedpersons',
    verifiable: true,
    searchable: true,
    columns: [
      { key: 'name', label: 'Name', render: (r) => [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' ') },
      { key: 'role', label: 'Role', render: (r) => r.role || '—' },
    ],
    fields: [
      { name: 'firstName', label: 'First Name', type: 'text', required: true },
      { name: 'middleName', label: 'Middle Name', type: 'text' },
      { name: 'lastName', label: 'Last Name', type: 'text', required: true },
      { name: 'suffix', label: 'Suffix', type: 'text' },
      { name: 'nickname', label: 'Nickname', type: 'text' },
      { name: 'canonicalKey', label: 'Canonical Key (optional unique slug)', type: 'text' },
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        options: [
          'LAWYER_DEFENSE',
          'LAWYER_PROSECUTION',
          'JUDGE',
          'WITNESS_EYEWITNESS',
          'WITNESS_ALIBI',
          'WITNESS_EXPERT',
          'WITNESS_INFORMANT',
          'POLICE_DETECTIVE',
          'POLICE_OFFICER',
          'VICTIM',
          'FAMILY_MEMBER',
          'JOURNALIST',
          'AUTHOR',
          'DIRECTOR',
          'HOST',
          'ACTIVIST',
          'ACCUSER',
          'ACTUAL_PERPETRATOR',
          'CO_DEFENDANT',
          'SUBJECT_EXONEREE',
          'SUBJECT_OTHER',
          'OTHER',
          'UNKNOWN',
        ],
      },
      { name: 'notes', label: 'Notes', type: 'textarea' },
      ...VERIFICATION_FIELDS,
    ],
  },

  contributingfactors: {
    key: 'contributingfactors',
    title: 'Contributing Factors',
    singular: 'Contributing Factor',
    endpoint: '/admin/contributingfactors',
    verifiable: true,
    searchable: false,
    columns: [
      { key: 'code', label: 'Enum Code', render: (r) => r.code || '—' },
      { key: 'name', label: 'Factor Name', render: (r) => r.name },
      { key: 'description', label: 'Description', render: (r) => (r.description ? `${r.description.slice(0, 80)}${r.description.length > 80 ? '…' : ''}` : '—') },
    ],
    fields: [
      {
        name: 'code',
        label: 'Standard Factor Enum',
        type: 'select',
        required: true,
        options: [
          'FALSE_CONFESSION',
          'OFFICIAL_MISCONDUCT',
          'POLICE_MISCONDUCT',
          'PROSECUTORIAL_MISCONDUCT',
          'WITHHELD_EXCULPATORY_EVIDENCE',
          'MISTAKEN_EYEWITNESS_IDENTIFICATION',
          'PERJURY_OR_FALSE_ACCUSATION',
          'FALSE_OR_MISLEADING_FORENSIC_EVIDENCE',
          'INADEQUATE_LEGAL_DEFENSE',
          'JAILHOUSE_INFORMANT',
          'TUNNEL_VISION_RUSH_TO_JUDGMENT',
          'RACIAL_BIAS',
          'PREJUDICIAL_JOINDER_JOINT_TRIAL',
          'MEDIA_SENSATIONALISM',
          'COERCED_PLEA',
          'UNRELIABLE_WITNESS',
        ],
      },
      { name: 'name', label: 'Display Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      ...VERIFICATION_FIELDS,
    ],
  },

  crimecategories: {
    key: 'crimecategories',
    title: 'Crime Categories',
    singular: 'Crime Category',
    endpoint: '/admin/crimecategories',
    verifiable: false,
    searchable: false,
    columns: [
      { key: 'crime_name', label: 'Crime Name', render: (r) => r.crime_name },
      { key: 'severity_order', label: 'Severity Order', render: (r) => r.severity_order ?? '—' },
    ],
    fields: [
      { name: 'crime_name', label: 'Crime Name', type: 'text', required: true },
      { name: 'severity_order', label: 'Severity Order', type: 'number' },
    ],
  },

  individualgroups: {
    key: 'individualgroups',
    title: 'Individual Groups',
    singular: 'Individual Group',
    endpoint: '/admin/individualgroups',
    verifiable: false,
    searchable: false,
    columns: [
      { key: 'name', label: 'Group Name', render: (r) => r.name },
      { key: 'members', label: 'Members', render: (r) => r._count?.members ?? '—' },
    ],
    fields: [
      { name: 'name', label: 'Group Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },

  informationsources: {
    key: 'informationsources',
    title: 'Information Sources (Provenance)',
    singular: 'Information Source',
    endpoint: '/admin/informationsources',
    verifiable: false,
    searchable: false,
    columns: [
      { key: 'name', label: 'Source Name', render: (r) => r.name },
      { key: 'baseUrl', label: 'Base URL', render: (r) => r.baseUrl || '—' },
      { key: 'links', label: 'Citations', render: (r) => r._count?.individualLinks ?? '—' },
    ],
    fields: [
      { name: 'name', label: 'Source Name', type: 'text', required: true },
      { name: 'baseUrl', label: 'Base URL', type: 'text' },
      { name: 'retrievedAt', label: 'Last Retrieved Date', type: 'date' },
    ],
  },
};
