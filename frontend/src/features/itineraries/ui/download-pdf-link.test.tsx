import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DownloadPdfLink } from './download-pdf-link';

describe('DownloadPdfLink (ITN-28)', () => {
  it('links to the itinerary PDF as a download', () => {
    render(<DownloadPdfLink itineraryId="6af0eaaec77901aa9f228658" />);
    const link = screen.getByRole('link', { name: 'Download PDF' });
    expect(link).toHaveAttribute(
      'href',
      '/api/itineraries/6af0eaaec77901aa9f228658/pdf',
    );
    expect(link).toHaveAttribute('download');
  });
});
