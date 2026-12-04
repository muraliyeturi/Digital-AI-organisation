import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StageTracker from './components/StageTracker';
import { money, label } from './lib/utils';

describe('web', () => {
  it('formats money and labels', () => {
    expect(money(1234.5, 'USD')).toBe('$1,235');
    expect(money(100, 'AED')).toMatch(/AED/);
    expect(label('estimate_accepted')).toBe('Estimate accepted');
  });
  it('renders the 9-stage tracker with the current stage highlighted', () => {
    const stages = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    render(<StageTracker stages={stages} current={4} status="active" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.queryByText('1')).toBeNull(); // completed stages show a check
  });
});
