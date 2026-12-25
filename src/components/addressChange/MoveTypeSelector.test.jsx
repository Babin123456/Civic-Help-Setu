import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import MoveTypeSelector from './MoveTypeSelector';
import { MOVE_TYPES } from '../../data/addressChangeContract';

describe('MoveTypeSelector radio cards', () => {
  const render = (moveType = MOVE_TYPES[0]) => renderToStaticMarkup(
    <MoveTypeSelector
      moveType={moveType}
      originState=""
      destinationState=""
      onChangeMoveType={vi.fn()}
      onChangeOriginState={vi.fn()}
      onChangeDestinationState={vi.fn()}
    />
  );

  it('exposes a single selected radio option with visible text and an icon', () => {
    const html = render(MOVE_TYPES[0]);

    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('role="radio"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('data-selected="true"');
    expect(html).toContain('Selected');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('min-height:7rem');
  });

  it('keeps unselected options distinguishable without relying on color alone', () => {
    const html = render(MOVE_TYPES[0]);

    expect(html).toContain('data-selected="false"');
    expect(html).toContain('>Select</span>');
    expect(html).toContain('>Selected</span>');
  });
});
