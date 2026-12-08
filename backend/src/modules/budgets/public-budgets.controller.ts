import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { ITINERARY_PARAM } from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { BudgetSummaryDto, BudgetSummaryQueryDto } from './dto/budget.dto';

/**
 * Budget summary of a public itinerary for guests (ITN-21). A separate controller from BudgetsController
 * (which is @Roles(Role.User) as a whole) so that its OpenAPI operation lists no cookie security and no
 * 401/403, as for PublicItinerariesController.
 */
@ApiTags('Budgets')
@Controller('itineraries/public')
export class PublicBudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get(':id/budget-summary')
  @Public()
  @ApiOperation({
    summary: 'ITN-21 Budget summary of a public itinerary (guests allowed)',
    description:
      'The same totals as GET /itineraries/:id/budget-summary, for guests viewing a public itinerary. Converted to ?currency=, else the platform currency. Only a public itinerary that an admin has not hidden and whose owner has not deactivated their account is returned; a private, hidden or unknown itinerary is 404. Signed-in users use the route without /public to also see their own private itineraries.',
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiOkResponse({ type: BudgetSummaryDto })
  @ApiErrorResponses(400, 404, 503)
  summary(
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: BudgetSummaryQueryDto,
  ): Promise<BudgetSummaryDto> {
    return this.budgets.summary(null, id, query.currency);
  }
}
