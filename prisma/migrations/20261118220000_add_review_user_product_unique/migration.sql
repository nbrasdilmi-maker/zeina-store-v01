-- SEC-006: prevent a user from reviewing the same product more than once.
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_userId_productId_key" UNIQUE ("userId", "productId");
