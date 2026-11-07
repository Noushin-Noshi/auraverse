import Addresses from './Addresses.jsx';

export default function Profile({ ctx }) {
  return (
    <main>
      <h2>Profile</h2>
      <p>Hello, {ctx.user.name}</p>
      <div className="row">
        <button onClick={() => ctx.go('orders')}>My orders</button>
        <button onClick={() => ctx.go('wishlist')}>Wishlist</button>
        <button onClick={() => ctx.go('notifications')}>Notifications</button>
        <button onClick={() => ctx.go('help')}>Help</button>
        {ctx.user.role === 'customer' && <button className="ghost" onClick={() => ctx.go('sellerapply')}>Become a seller</button>}
        <button className="ghost" onClick={ctx.logout}>Logout</button>
      </div>
      <h3>Saved addresses</h3>
      <Addresses />
    </main>
  );
}