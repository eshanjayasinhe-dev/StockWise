# Demo data

Seed a small test dataset into the local StockWise workspace:

```powershell
cd backend
python demo_data.py
```

It adds four `[DEMO DELETE ME]` products, sample sales for one product over 42 days, and low-stock alerts. Demo records are tagged with the batch ID `stockwise-demo-delete-me-v1`, so they are easy to distinguish from business records.

Remove only the demo batch when you are ready to enter your own data:

```powershell
cd backend
python demo_data.py --cleanup
```

The script refuses to run when `ENVIRONMENT=production` and does not modify user accounts or workspace settings.
