# How to build your microservices

## 1. Start your service

Your 2 folders already exist in `services/` (copies of `services/_template`, see docs/contracts.md for which are yours).

```sh
npm run setup                          # once, after cloning
npm run dev -- gateway auth fleet      # use your own service names
```

(`sh scripts/new-service.sh <name> <port>` is only for adding an extra service later.)

Check `http://localhost:8080/api/vehicles/health` says `"database": "up"`.

## 2. Inside a service (all 7 NestJS building blocks)

```
src/
  main.ts              createApp(...) + listen(...): pipes, interceptor, filter, Swagger are already set up
  app.module.ts        add your feature module to imports
  vehicles/
    vehicle.schema.ts  @Schema() class + SchemaFactory (Mongoose)
    dto.ts             DTO classes with class-validator decorators (validated by the global ValidationPipe)
    vehicles.controller.ts   @Controller('vehicles')  -> /api/vehicles through the gateway
    vehicles.service.ts      business logic, @InjectModel(Vehicle.name)
    vehicles.module.ts       MongooseModule.forFeature([...])
```

Your report must list your Controller, Service, Module, Pipes, Interceptor, DTO and Guard by file name. The
shared ones count when you use them: `ValidationPipe` / `ParseObjectIdPipe` (Pipes), `ResponseInterceptor`
(Interceptor), `InternalSecretGuard` (Guard). Writing one of your own of each is even better.

## 3. Rules

- **Paths**: plural, kebab-case, under your prefix: `GET /vehicles`, `GET /vehicles/:id`, `PATCH /vehicles/:id/status`.
- **Service-to-service** endpoints go under `/internal/...`: the gateway never forwards them.
- **Your database only.** Need another member's data? Call their API with `internalRequest()`.
- **Return plain data**; the interceptor wraps it. **Throw** Nest exceptions (`NotFoundException`, ...) for errors.
- **Lists**: `@Query() q: PaginationQueryDto` and `return Paginated.of(items, total, q)`.
- **Who is calling**: `@CurrentUser() user` → `{ userId, role }` (401 if not logged in), or `@OptionalUser()` on public routes.
- **Calling a teammate's service**:
  ```ts
  const car = await internalRequest<Car>('GET', `${process.env.FLEET_SERVICE_URL ?? 'http://localhost:3002'}/vehicles/${id}`);
  ```
- New env var? Add it to `.env.example` with a comment. Never commit `.env`.

## 4. Git

- One branch per piece of work: `m1/fleet-crud`. Push from your own account (graded!).
- Pull request to `main`, one teammate reviews.
- Changing `packages/common`, the gateway route rules or `docs/contracts.md` affects everyone: say it in the group first.
