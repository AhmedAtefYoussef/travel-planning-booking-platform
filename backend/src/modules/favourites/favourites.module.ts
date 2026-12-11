import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HotelsModule } from '../hotels';
import { ItinerariesModule } from '../itineraries';
import { FavouritesController } from './favourites.controller';
import { FavouritesService } from './favourites.service';
import { Favourite, FavouriteSchema } from './schemas/favourite.schema';

/**
 * Favourites (BON-02): a registered user's saved hotels and public itineraries. The hotel and itinerary
 * read models come from the two modules' public APIs (HotelsModule and ItinerariesModule export their
 * models), and the unique {userId, type, targetId} index is built at startup. Author names and account
 * state come from the global users module.
 */
@Module({
  imports: [
    HotelsModule,
    ItinerariesModule,
    MongooseModule.forFeature([
      { name: Favourite.name, schema: FavouriteSchema },
    ]),
  ],
  controllers: [FavouritesController],
  providers: [FavouritesService],
})
export class FavouritesModule {}
