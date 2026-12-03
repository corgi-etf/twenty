import type { ChangeEvent, ReactNode } from 'react';

import {
  validateTargetMatchFilters,
  type ContactMethod,
  type CrmMappingFilter,
  type OutreachStatus,
  type SortDirection,
  type TargetMatchFilterOptions,
  type TargetMatchFilters,
  type TargetMatchSort,
  type TargetMatchSortField,
} from 'src/front-components/thirteen-f-workspace/target-match-filter-sort';
import type { TargetMappingRelationship } from 'src/front-components/thirteen-f-workspace/types';

const RELATIONSHIP_LABELS: Record<TargetMappingRelationship, string> = {
  PEER_FUND: 'Peer fund',
  REFERENCE_ASSET: 'Reference asset',
  PORTFOLIO_CONSTITUENT: 'Portfolio constituent',
  SELF_FUND: 'Self',
};
const CONTACT_METHOD_LABELS: Record<ContactMethod, string> = {
  phoneCall: 'Phone',
  email: 'Email',
  linkedin: 'LinkedIn',
  meeting: 'Meeting',
  other: 'Other',
};
const OUTREACH_STATUS_OPTIONS: Array<{
  value: OutreachStatus;
  label: string;
}> = [
  { value: 'contacted', label: 'Contacted' },
  { value: 'uncontacted', label: 'Uncontacted' },
  { value: 'unknown', label: 'Unknown' },
];
const SORT_OPTIONS: Array<{ value: TargetMatchSortField; label: string }> = [
  { value: 'peer_exposure', label: 'Peer exposure' },
  { value: 'mapped_exposure', label: 'Mapped exposure' },
  { value: 'portfolio_value', label: 'Portfolio value' },
  { value: 'aum', label: 'AUM' },
  { value: 'contact_recency', label: 'Contact recency' },
  { value: 'total_contacts', label: 'Total contacts' },
  { value: 'distinct_mapped_assets', label: 'Distinct mapped assets' },
  { value: 'positions', label: 'Positions' },
  { value: 'firm_name', label: 'Firm name' },
];

const STYLES = {
  toolbar: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 14,
    border: '1px solid #E4E7EC',
    borderRadius: 10,
    background: '#F8FAFC',
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heading: { margin: 0, color: '#141414', fontSize: 15 },
  muted: { color: '#667085', fontSize: 12, lineHeight: 1.45 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
    gap: 10,
  },
  fieldset: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
    gap: 8,
    margin: 0,
    padding: '10px 12px 12px',
    border: '1px solid #E4E7EC',
    borderRadius: 8,
  },
  legend: { padding: '0 5px', color: '#475467', fontSize: 12, fontWeight: 650 },
  label: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    color: '#475467',
    fontSize: 11,
    fontWeight: 600,
  },
  input: {
    boxSizing: 'border-box',
    width: '100%',
    minHeight: 34,
    padding: '6px 8px',
    border: '1px solid #D0D5DD',
    borderRadius: 7,
    background: '#FFFFFF',
    color: '#141414',
    font: 'inherit',
    fontWeight: 400,
  },
  multiSelect: {
    boxSizing: 'border-box',
    width: '100%',
    minHeight: 74,
    padding: 5,
    border: '1px solid #D0D5DD',
    borderRadius: 7,
    background: '#FFFFFF',
    color: '#141414',
    font: 'inherit',
    fontWeight: 400,
  },
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 8 },
  button: {
    minHeight: 34,
    padding: '6px 10px',
    border: '1px solid #D0D5DD',
    borderRadius: 7,
    background: '#FFFFFF',
    color: '#344054',
    cursor: 'pointer',
    font: 'inherit',
    fontSize: 12,
    fontWeight: 650,
  },
  error: {
    gridColumn: '1 / -1',
    color: '#B42318',
    fontSize: 11,
    fontWeight: 600,
    lineHeight: 1.4,
  },
} as const;

const selectedValues = (event: ChangeEvent<HTMLSelectElement>) =>
  Array.from(event.currentTarget.selectedOptions, (option) => option.value);

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label style={STYLES.label}>
    <span>{label}</span>
    {children}
  </label>
);

const RangeFields = ({
  legend,
  minimumLabel,
  maximumLabel,
  minimumValue,
  maximumValue,
  inputMode,
  error,
  errorId,
  onMinimumChange,
  onMaximumChange,
}: {
  legend: string;
  minimumLabel: string;
  maximumLabel: string;
  minimumValue: string;
  maximumValue: string;
  inputMode: 'decimal' | 'numeric';
  error?: string;
  errorId: string;
  onMinimumChange(value: string): void;
  onMaximumChange(value: string): void;
}) => (
  <fieldset style={STYLES.fieldset}>
    <legend style={STYLES.legend}>{legend}</legend>
    <Field label={minimumLabel}>
      <input
        type="text"
        inputMode={inputMode}
        aria-label={minimumLabel}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        value={minimumValue}
        onChange={(event) => onMinimumChange(event.target.value)}
        style={STYLES.input}
      />
    </Field>
    <Field label={maximumLabel}>
      <input
        type="text"
        inputMode={inputMode}
        aria-label={maximumLabel}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        value={maximumValue}
        onChange={(event) => onMaximumChange(event.target.value)}
        style={STYLES.input}
      />
    </Field>
    {error ? (
      <div id={errorId} style={STYLES.error} role="alert" aria-live="assertive">
        {error}
      </div>
    ) : null}
  </fieldset>
);

export const TargetMatchFilterToolbar = ({
  filters,
  sort,
  options,
  filteredCount,
  totalCount,
  onFiltersChange,
  onSortChange,
  onReset,
}: {
  filters: TargetMatchFilters;
  sort: TargetMatchSort;
  options: TargetMatchFilterOptions;
  filteredCount: number;
  totalCount: number;
  onFiltersChange(filters: TargetMatchFilters): void;
  onSortChange(sort: TargetMatchSort): void;
  onReset(): void;
}) => {
  const updateFilters = <Key extends keyof TargetMatchFilters>(
    key: Key,
    value: TargetMatchFilters[Key],
  ) => onFiltersChange({ ...filters, [key]: value });
  const direction: SortDirection = sort.direction === 'desc' ? 'asc' : 'desc';
  const errors = validateTargetMatchFilters(filters);

  return (
    <section style={STYLES.toolbar} aria-label="Filter and sort matching firms">
      <div style={STYLES.header}>
        <div>
          <h3 style={STYLES.heading}>Filtered matching firms</h3>
          <div style={STYLES.muted} aria-live="polite">
            Showing {filteredCount} of {totalCount} firms
          </div>
        </div>
        <button
          type="button"
          style={STYLES.button}
          aria-label="Reset filters and sorting"
          onClick={onReset}
        >
          Reset
        </button>
      </div>

      <div style={STYLES.grid}>
        <Field label="Outreach status">
          <select
            multiple
            aria-label="Outreach status"
            value={filters.outreachStatuses}
            onChange={(event) =>
              updateFilters(
                'outreachStatuses',
                selectedValues(event) as OutreachStatus[],
              )
            }
            style={STYLES.multiSelect}
          >
            {OUTREACH_STATUS_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="CRM mapping">
          <select
            aria-label="CRM mapping"
            value={filters.crmMapping}
            onChange={(event) =>
              updateFilters(
                'crmMapping',
                event.target.value as CrmMappingFilter,
              )
            }
            style={STYLES.input}
          >
            <option value="all">All firms</option>
            <option value="mapped">Mapped to CRM</option>
            <option value="unmapped">Unmapped from CRM</option>
          </select>
        </Field>
        <Field label="Mapped asset or fund ticker">
          <select
            multiple
            aria-label="Mapped asset or fund ticker"
            value={filters.mappedTickers}
            onChange={(event) =>
              updateFilters('mappedTickers', selectedValues(event))
            }
            style={STYLES.multiSelect}
          >
            {options.mappedTickers.map((ticker) => (
              <option key={ticker} value={ticker}>
                {ticker}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Relationship type">
          <select
            multiple
            aria-label="Relationship type"
            value={filters.relationships}
            onChange={(event) =>
              updateFilters(
                'relationships',
                selectedValues(event) as TargetMappingRelationship[],
              )
            }
            style={STYLES.multiSelect}
          >
            {options.relationships.map((relationship) => (
              <option key={relationship} value={relationship}>
                {RELATIONSHIP_LABELS[relationship]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Contact method">
          <select
            multiple
            aria-label="Contact method"
            value={filters.contactMethods}
            onChange={(event) =>
              updateFilters(
                'contactMethods',
                selectedValues(event) as ContactMethod[],
              )
            }
            style={STYLES.multiSelect}
          >
            {options.contactMethods.map((method) => (
              <option key={method} value={method}>
                {CONTACT_METHOD_LABELS[method]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div style={STYLES.grid}>
        <RangeFields
          legend="Peer exposure (%)"
          minimumLabel="Minimum peer exposure percent"
          maximumLabel="Maximum peer exposure percent"
          minimumValue={filters.peerExposureMin}
          maximumValue={filters.peerExposureMax}
          inputMode="decimal"
          error={errors.peerExposure}
          errorId="target-match-error-peer-exposure"
          onMinimumChange={(value) => updateFilters('peerExposureMin', value)}
          onMaximumChange={(value) => updateFilters('peerExposureMax', value)}
        />
        <RangeFields
          legend="Mapped exposure (%)"
          minimumLabel="Minimum mapped exposure percent"
          maximumLabel="Maximum mapped exposure percent"
          minimumValue={filters.mappedExposureMin}
          maximumValue={filters.mappedExposureMax}
          inputMode="decimal"
          error={errors.mappedExposure}
          errorId="target-match-error-mapped-exposure"
          onMinimumChange={(value) => updateFilters('mappedExposureMin', value)}
          onMaximumChange={(value) => updateFilters('mappedExposureMax', value)}
        />
        <RangeFields
          legend="Portfolio value"
          minimumLabel="Minimum portfolio value"
          maximumLabel="Maximum portfolio value"
          minimumValue={filters.portfolioValueMin}
          maximumValue={filters.portfolioValueMax}
          inputMode="decimal"
          error={errors.portfolioValue}
          errorId="target-match-error-portfolio-value"
          onMinimumChange={(value) => updateFilters('portfolioValueMin', value)}
          onMaximumChange={(value) => updateFilters('portfolioValueMax', value)}
        />
        <RangeFields
          legend="Assets under management"
          minimumLabel="Minimum AUM"
          maximumLabel="Maximum AUM"
          minimumValue={filters.aumMin}
          maximumValue={filters.aumMax}
          inputMode="decimal"
          error={errors.aum}
          errorId="target-match-error-aum"
          onMinimumChange={(value) => updateFilters('aumMin', value)}
          onMaximumChange={(value) => updateFilters('aumMax', value)}
        />
        <RangeFields
          legend="Positions"
          minimumLabel="Minimum positions"
          maximumLabel="Maximum positions"
          minimumValue={filters.positionsMin}
          maximumValue={filters.positionsMax}
          inputMode="numeric"
          error={errors.positions}
          errorId="target-match-error-positions"
          onMinimumChange={(value) => updateFilters('positionsMin', value)}
          onMaximumChange={(value) => updateFilters('positionsMax', value)}
        />
        <RangeFields
          legend="Total contacts"
          minimumLabel="Minimum total contacts"
          maximumLabel="Maximum total contacts"
          minimumValue={filters.totalContactsMin}
          maximumValue={filters.totalContactsMax}
          inputMode="numeric"
          error={errors.totalContacts}
          errorId="target-match-error-total-contacts"
          onMinimumChange={(value) => updateFilters('totalContactsMin', value)}
          onMaximumChange={(value) => updateFilters('totalContactsMax', value)}
        />
      </div>

      <div style={STYLES.grid}>
        <Field label="Last contacted from">
          <input
            type="date"
            aria-label="Last contacted from"
            aria-invalid={Boolean(errors.lastContacted)}
            aria-describedby={
              errors.lastContacted
                ? 'target-match-error-last-contacted'
                : undefined
            }
            value={filters.lastContactedFrom}
            onChange={(event) =>
              updateFilters('lastContactedFrom', event.target.value)
            }
            style={STYLES.input}
          />
        </Field>
        <Field label="Last contacted to">
          <input
            type="date"
            aria-label="Last contacted to"
            aria-invalid={Boolean(errors.lastContacted)}
            aria-describedby={
              errors.lastContacted
                ? 'target-match-error-last-contacted'
                : undefined
            }
            value={filters.lastContactedTo}
            onChange={(event) =>
              updateFilters('lastContactedTo', event.target.value)
            }
            style={STYLES.input}
          />
        </Field>
        <Field label="Sort matching firms by">
          <select
            aria-label="Sort matching firms by"
            value={sort.field}
            onChange={(event) =>
              onSortChange({
                ...sort,
                field: event.target.value as TargetMatchSortField,
              })
            }
            style={STYLES.input}
          >
            {SORT_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <div style={STYLES.actions}>
          <button
            type="button"
            style={STYLES.button}
            aria-label={`Sort direction: ${sort.direction === 'desc' ? 'descending' : 'ascending'}`}
            onClick={() => onSortChange({ ...sort, direction })}
          >
            {sort.direction === 'desc' ? 'Descending' : 'Ascending'}
          </button>
        </div>
        {errors.lastContacted ? (
          <div
            id="target-match-error-last-contacted"
            style={STYLES.error}
            role="alert"
            aria-live="assertive"
          >
            {errors.lastContacted}
          </div>
        ) : null}
      </div>
      <div style={STYLES.muted}>
        Use Command or Control while selecting to choose multiple values. AUM
        and money ranges accept K, M, B, or T suffixes.
      </div>
    </section>
  );
};
