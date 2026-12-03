import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';

import { QuickLogCompanyActivityFields } from '@/activities/quick-log/components/QuickLogCompanyActivityFields';

jest.mock('@/ui/input/components/Select', () => ({
  Select: () => null,
}));

jest.mock('@/ui/input/components/SettingsTextInput', () => ({
  SettingsTextInput: () => null,
}));

jest.mock('@/ui/input/components/TextArea', () => ({
  TextArea: ({ label }: { label: string }) => <textarea aria-label={label} />,
}));

const baseProps = {
  instanceId: 'quick-log-test',
  outcome: 'connected' as const,
  notes: '',
  emailBody: '',
  contactId: null,
  followUpDate: '',
  contactOptions: [],
  isContactLoading: false,
  onActivityTypeChange: jest.fn(),
  onOutcomeChange: jest.fn(),
  onNotesChange: jest.fn(),
  onEmailBodyChange: jest.fn(),
  onContactIdChange: jest.fn(),
  onFollowUpDateChange: jest.fn(),
};

describe('QuickLogCompanyActivityFields', () => {
  it('shows email body only when the activity is an email', () => {
    const { rerender } = render(
      <I18nProvider i18n={i18n}>
        <QuickLogCompanyActivityFields
          {...baseProps}
          activityType="phone_call"
        />
      </I18nProvider>,
    );

    expect(screen.queryByLabelText('Email body')).not.toBeInTheDocument();

    rerender(
      <I18nProvider i18n={i18n}>
        <QuickLogCompanyActivityFields {...baseProps} activityType="email" />
      </I18nProvider>,
    );

    expect(screen.getByLabelText('Email body')).toBeInTheDocument();
  });
});
