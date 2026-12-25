import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import WizardStepProgress from './WizardStepProgress';

describe('WizardStepProgress', () => {
  it('identifies completed, current, and upcoming steps for assistive technology', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={2} totalSteps={3} />);
    expect(html).toContain('aria-label="Form progress"');
    expect(html).toContain('Your profile: completed');
    expect(html).toContain('Your details: current');
    expect(html).toContain('Your results: upcoming');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain('data-step-status="completed"');
    expect(html).toContain('data-step-status="current"');
    expect(html).toContain('data-step-status="upcoming"');
    expect(html).toContain('<svg');
  });

  it('shows a numeric progress summary', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={2} totalSteps={4} />);
    expect(html).toContain('Step 2 of 4');
    expect(html).toContain('50% complete');
  });

  it('clamps invalid step values instead of rendering invalid progress', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={99} totalSteps={3} />);
    expect(html).toContain('Step 3 of 3');
    expect(html).toContain('100% complete');
  });

  it('supports custom step labels and unknown label fallbacks', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={1} totalSteps={4} labels={['Profile']} />);
    expect(html).toContain('Profile: current');
    expect(html).toContain('Step 4: upcoming');
  });

  it('keeps every stage represented when the workflow grows', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={3} totalSteps={5} labels={['One', 'Two', 'Three', 'Four', 'Five']} />);
    expect(html).toContain('One: completed');
    expect(html).toContain('Two: completed');
    expect(html).toContain('Three: current');
    expect(html).toContain('Four: upcoming');
    expect(html).toContain('Five: upcoming');
  });

  it('uses safe defaults for zero or non-numeric totals', () => {
    const zero = renderToStaticMarkup(<WizardStepProgress currentStep={0} totalSteps={0} />);
    const invalid = renderToStaticMarkup(<WizardStepProgress currentStep="invalid" totalSteps="invalid" />);
    expect(zero).toContain('Step 1 of 1');
    expect(invalid).toContain('Step 1 of 1');
  });

  it('guards against infinite totals and current-step values', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={Infinity} totalSteps={Infinity} />);
    expect(html).toContain('Step 1 of 1');
    expect(html).toContain('100% complete');
  });

  it('caps an unexpectedly large step count to a manageable display', () => {
    const html = renderToStaticMarkup(<WizardStepProgress currentStep={30} totalSteps={30} />);
    expect(html).toContain('Step 12 of 12');
  });

  it('wraps long custom labels without removing the current-step indicator', () => {
    const html = renderToStaticMarkup(
      <WizardStepProgress
        currentStep={1}
        totalSteps={2}
        labels={['A very long step label for a narrow mobile screen', 'Next']}
      />
    );

    expect(html).toContain('overflow-wrap:anywhere');
    expect(html).toContain('A very long step label for a narrow mobile screen: current');
    expect(html).toContain('Step 1 of 2');
  });
});
