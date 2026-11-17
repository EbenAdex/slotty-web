import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AppConfig } from '../config/configuration';
import { DatabaseBootstrapService } from './database-bootstrap.service';
import { ModelsModule } from './models.module';
import { TransactionRunner } from './transaction-runner.service';

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const logger = new Logger('MongoDB');
        return {
          uri: config.get('mongodb', { infer: true }).uri,
          // Index builds on startup keep the schema's unique/partial indexes in
          // force; in very large deployments build indexes out of band instead.
          autoIndex: true,
          retryWrites: true,
          serverSelectionTimeoutMS: 10_000,
          maxPoolSize: 50,
          connectionFactory: (connection: Connection) => {
            connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
            connection.on('reconnected', () => logger.log('MongoDB reconnected'));
            connection.on('error', (err: Error) => logger.error(`MongoDB error: ${err.message}`));
            return connection;
          },
        };
      },
    }),
    ModelsModule,
  ],
  providers: [TransactionRunner, DatabaseBootstrapService],
  exports: [TransactionRunner, ModelsModule],
})
export class DatabaseModule {}
