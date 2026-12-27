# Contract: Access Matrix

Each cell is proven by a pgTAP test (Principle IX).

| Action | Block admin | Apartment admin | Owner (own flat) | Owner (other flat, same block) | Other block / apartment | Super admin, no grant | Super admin, grant |
|---|---|---|---|---|---|---|---|
| Read payment details + QR | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Save payment details / upload QR | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Payment details history | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Submit payment (UPI) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Read payments / screenshots | all in block | all in block | own flat only | ❌ | ❌ | ❌ | collections total only via logged fn |
| Verify / reject / undo / cash | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Direct table writes on payments | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Any payment write dated in a closed month | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
