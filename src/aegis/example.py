
from aegis.event import Event

event = Event.create(
    source="firewall",
    category="authentication",
    host="server-01",
    payload={
        "action": "login_failed",
    },
)

print(event)
print("\nIdentificador:", event.event_id)
print("Categoría:", event.category)
print("Información:", event.payload)
