import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { TargetMatchFilterToolbar } from 'src/front-components/thirteen-f-workspace/target-match-filter-toolbar';
import {
  DEFAULT_TARGET_MATCH_FILTERS,
  DEFAULT_TARGET_MATCH_SORT,
} from 'src/front-components/thirteen-f-workspace/target-match-filter-sort';

describe('target match filter toolbar', () => {
  it('renders every filter and sort with accessible labels and honest counts', () => {
    const html = renderToStaticMarkup(
      <TargetMatchFilterToolbar
        filters={DEFAULT_TARGET_MATCH_FILTERS}
        sort={DEFAULT_TARGET_MATCH_SORT}
        options={{
          mappedTickers: ['KWH', 'SHYG'],
          relationships: ['PEER_FUND', 'REFERENCE_ASSET'],
          contactMethods: ['email', 'meeting'],
        }}
        filteredCount={12}
        totalCount={254}
        onFiltersChange={() => undefined}
        onSortChange={() => undefined}
        onReset={() => undefined}
      />,
    );

    expect(html).toContain('Filtered matching firms');
    expect(html).toContain('Showing 12 of 254 firms');
    for (const label of [
      'Outreach status',
      'CRM mapping',
      'Mapped asset or fund ticker',
      'Relationship type',
      'Contact method',
      'Minimum peer exposure percent',
      'Maximum peer exposure percent',
      'Minimum mapped exposure percent',
      'Maximum mapped exposure percent',
      'Minimum portfolio value',
      'Maximum portfolio value',
      'Minimum AUM',
      'Maximum AUM',
      'Minimum positions',
      'Maximum positions',
      'Minimum total contacts',
      'Maximum total contacts',
      'Last contacted from',
      'Last contacted to',
      'Sort matching firms by',
      'Sort direction: descending',
      'Reset filters and sorting',
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('Peer exposure');
    expect(html).toContain('Firm name');
    expect(html).toContain('KWH');
    expect(html).toContain('SHYG');
    expect(html).toContain('Peer fund');
    expect(html).toContain('Reference asset');
    expect(html).toContain('Email');
    expect(html).toContain('Meeting');
  });

  it('announces invalid and reversed ranges and describes their inputs', () => {
    const html = renderToStaticMarkup(
      <TargetMatchFilterToolbar
        filters={{
          ...DEFAULT_TARGET_MATCH_FILTERS,
          peerExposureMin: 'bad',
          positionsMin: '10',
          positionsMax: '5',
          lastContactedFrom: '2026-12-03',
          lastContactedTo: '2026-12-01',
        }}
        sort={DEFAULT_TARGET_MATCH_SORT}
        options={{ mappedTickers: [], relationships: [], contactMethods: [] }}
        filteredCount={0}
        totalCount={254}
        onFiltersChange={() => undefined}
        onSortChange={() => undefined}
        onReset={() => undefined}
      />,
    );

    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(
      'aria-describedby="target-match-error-peer-exposure"',
    );
    expect(html).toContain('aria-describedby="target-match-error-positions"');
    expect(html).toContain(
      'aria-describedby="target-match-error-last-contacted"',
    );
    expect(html).toContain('id="target-match-error-peer-exposure"');
    expect(html).toContain('id="target-match-error-positions"');
    expect(html).toContain('id="target-match-error-last-contacted"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Enter a valid non-negative number.');
    expect(html).toContain('Minimum must not exceed maximum.');
    expect(html).toContain('From date must not be after to date.');
  });
});
