import { Controller, Get, Param, Query, StreamableFile } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { OptionalAuth, OptionalUser } from '../../common/auth/auth.decorators';
import type { AuthUser } from '../../common/auth/auth.types';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { ItineraryPdfQueryDto } from './dto/pdf.dto';
import { ItineraryPdfService } from './itinerary-pdf.service';

/** PDF export of an itinerary (ITN-28). */
@ApiTags('Itineraries')
@Controller('itineraries')
export class ItineraryPdfController {
  constructor(private readonly pdf: ItineraryPdfService) {}

  @Get(':id/pdf')
  @OptionalAuth()
  @ApiOperation({
    summary: 'ITN-28 Export or print an itinerary as PDF',
    description:
      "The same people who can read the itinerary can download it: its owner (private or public), or anyone, a guest included, when it is PUBLIC, not hidden by an admin and its owner has not deactivated their account (ITN-21). A private, hidden or unknown itinerary is the same 404 (ACC-11). The PDF has the title, countries, dates, author, every day (number, date, city, notes) with its activities (name, time, notes, cost) and the budget summary: the cost of each city group and the whole budget per original currency, plus the whole budget converted to `?currency=` (else the caller's preferred currency, else the platform currency) with the date of the exchange rates. If no exchange rate is available the PDF is still produced, without the converted total and with a note. Sent as an attachment named itinerary-<title-slug>.pdf.",
  })
  @ApiParam({ name: 'id', description: 'Itinerary id' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'The itinerary PDF',
    content: {
      'application/pdf': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @ApiErrorResponses(400, 404)
  async pdfOf(
    @OptionalUser() user: AuthUser | undefined,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: ItineraryPdfQueryDto,
  ): Promise<StreamableFile> {
    const { filename, pdf } = await this.pdf.render(user, id, query.currency);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
    });
  }
}
