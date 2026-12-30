import { Note } from './note.model';
import { User } from './user.model';

// Associations live here so both models are defined before they are linked.
User.hasMany(Note, { foreignKey: { name: 'userId', allowNull: false }, onDelete: 'CASCADE' });
Note.belongsTo(User, { foreignKey: { name: 'userId', allowNull: false } });

export { Note, User };
